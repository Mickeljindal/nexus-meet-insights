/**
 * Service worker: the single source of truth for live sessions.
 *
 * MV3 suspends this worker after ~30s idle, so nothing is kept only in memory.
 * Every mutation is written back to chrome.storage.session, and the in-memory
 * map is just a cache that is rehydrated on demand.
 */

import type { ContentMessage, PanelMessage, WorkerMessage } from "../lib/messages";
import { PANEL_PORT } from "../lib/messages";
import {
  appendCues,
  appendEvent,
  createSession,
  endSession,
  nextId,
  reconcileRoster,
  setCueState,
  upsertSegment,
  type LiveSession,
} from "../lib/live-session";
import { extractCues } from "../lib/extract";

const STORAGE_PREFIX = "session:";
const ARCHIVE_KEY = "kivora:archive";

const cache = new Map<number, LiveSession>();
const ports = new Set<chrome.runtime.Port>();

function storageKey(tabId: number): string {
  return `${STORAGE_PREFIX}${tabId}`;
}

async function loadSession(tabId: number): Promise<LiveSession | null> {
  const cached = cache.get(tabId);
  if (cached) return cached;
  const key = storageKey(tabId);
  const stored = await chrome.storage.session.get(key);
  const session = stored[key] as LiveSession | undefined;
  if (session) cache.set(tabId, session);
  return session ?? null;
}

async function saveSession(session: LiveSession): Promise<void> {
  cache.set(session.tabId, session);
  await chrome.storage.session.set({ [storageKey(session.tabId)]: session });
}

async function clearSession(tabId: number): Promise<void> {
  cache.delete(tabId);
  await chrome.storage.session.remove(storageKey(tabId));
}

function broadcast(message: WorkerMessage): void {
  for (const port of Array.from(ports)) {
    try {
      port.postMessage(message);
    } catch {
      ports.delete(port);
    }
  }
}

async function broadcastSession(tabId: number): Promise<void> {
  const active = await activeMeetTabId();
  // Only push updates for the tab the user is actually looking at.
  if (active !== null && active !== tabId) return;
  const session = await loadSession(tabId);
  broadcast({ type: "worker/session", session, nowMs: Date.now() });
}

async function activeMeetTabId(): Promise<number | null> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id !== undefined && tab.url?.startsWith("https://meet.google.com/")) return tab.id;
  // Fall back to any Meet tab with a live session.
  const meetTabs = await chrome.tabs.query({ url: "https://meet.google.com/*" });
  for (const candidate of meetTabs) {
    if (candidate.id !== undefined && (await loadSession(candidate.id))) return candidate.id;
  }
  return null;
}

/* --------------------------- content ingestion --------------------------- */

async function handleContentMessage(message: ContentMessage, tabId: number): Promise<void> {
  if (message.type === "meet/joined") {
    const existing = await loadSession(tabId);
    if (existing && existing.meetingCode === message.meetingCode && existing.status !== "ended") {
      // Content script reloaded mid-call; keep the session and refresh metadata.
      await saveSession({
        ...existing,
        title: message.title,
        capabilities: message.capabilities,
      });
    } else {
      const session = createSession({
        tabId,
        meetingCode: message.meetingCode,
        title: message.title,
      });
      session.capabilities = message.capabilities;
      await saveSession(session);
    }
    await broadcastSession(tabId);
    return;
  }

  const session = await loadSession(tabId);
  if (!session || session.status === "ended") return;

  switch (message.type) {
    case "meet/capabilities": {
      await saveSession({ ...session, capabilities: message.capabilities });
      break;
    }

    case "meet/segment": {
      if (session.status !== "recording") break;
      // Rebase the content script's absolute clock onto the session clock.
      const segment = {
        ...message.segment,
        startMs: Math.max(0, message.segment.startMs - session.startedAtMs),
        endMs: Math.max(0, message.segment.endMs - session.startedAtMs),
      };
      let next = upsertSegment(session, segment);
      if (segment.final) {
        const roster = next.participants.map((p) => p.name);
        next = appendCues(next, extractCues(segment, roster));
      }
      await saveSession(next);
      break;
    }

    case "meet/event": {
      if (session.status !== "recording") break;
      const event = {
        ...message.event,
        id: nextId("evt"),
        atMs: Math.max(0, message.event.atMs - session.startedAtMs),
      };
      await saveSession(appendEvent(session, event));
      break;
    }

    case "meet/roster": {
      if (session.status !== "recording") break;
      const atMs = Math.max(0, Date.now() - session.startedAtMs);
      const { session: next } = reconcileRoster(session, message.present, atMs);
      await saveSession(next);
      break;
    }

    case "meet/left": {
      await saveSession(endSession(session, Date.now()));
      break;
    }
  }

  await broadcastSession(tabId);
}

/* ----------------------------- panel handling ---------------------------- */

async function handlePanelMessage(message: PanelMessage): Promise<void> {
  const tabId = await activeMeetTabId();
  if (tabId === null) {
    broadcast({ type: "worker/no-meet" });
    return;
  }

  if (message.type === "panel/subscribe") {
    const session = await loadSession(tabId);
    if (!session) {
      // Ask the content script to re-announce, in case the worker restarted.
      try {
        await chrome.tabs.sendMessage(tabId, { type: "worker/ping-content" });
      } catch {
        /* content script not injected yet */
      }
    }
    await broadcastSession(tabId);
    return;
  }

  const session = await loadSession(tabId);
  if (!session) {
    broadcast({ type: "worker/no-meet" });
    return;
  }

  switch (message.type) {
    case "panel/pause":
      await saveSession({ ...session, status: "paused" });
      break;
    case "panel/resume":
      await saveSession({ ...session, status: "recording" });
      break;
    case "panel/end":
      await saveSession(endSession(session, Date.now()));
      break;
    case "panel/reset":
      await clearSession(tabId);
      try {
        await chrome.tabs.sendMessage(tabId, { type: "worker/ping-content" });
      } catch {
        /* nothing listening */
      }
      break;
    case "panel/cue":
      await saveSession(setCueState(session, message.cueId, message.patch));
      break;
    case "panel/export": {
      const ended = session.status === "ended" ? session : endSession(session, Date.now());
      await saveSession(ended);
      await archive(ended);
      broadcast({ type: "worker/exported", payload: JSON.stringify(ended) });
      break;
    }
  }

  await broadcastSession(tabId);
}

async function archive(session: LiveSession): Promise<void> {
  const stored = await chrome.storage.local.get(ARCHIVE_KEY);
  const list = (stored[ARCHIVE_KEY] as LiveSession[] | undefined) ?? [];
  const deduped = [session, ...list.filter((s) => s.id !== session.id)].slice(0, 25);
  await chrome.storage.local.set({ [ARCHIVE_KEY]: deduped });
}

/* -------------------------------- wiring -------------------------------- */

chrome.runtime.onMessage.addListener((message: ContentMessage, sender, respond) => {
  const tabId = sender.tab?.id;
  if (tabId === undefined || !message?.type?.startsWith("meet/")) return undefined;
  void handleContentMessage(message, tabId).then(() => respond({ ok: true }));
  return true;
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== PANEL_PORT) return;
  ports.add(port);
  port.onDisconnect.addListener(() => ports.delete(port));
  port.onMessage.addListener((message: PanelMessage) => {
    void handlePanelMessage(message);
  });
  void handlePanelMessage({ type: "panel/subscribe" });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void (async () => {
    const session = await loadSession(tabId);
    if (session && session.status !== "ended") await archive(endSession(session, Date.now()));
    await clearSession(tabId);
  })();
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  void broadcastSession(tabId);
});

chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {
    /* older Chrome without panel behavior support */
  });
});
