/**
 * DOM probes for Google Meet.
 *
 * Meet ships obfuscated, frequently-rotated class names, so nothing here relies
 * on a single selector. Each probe tries stable structural signals first
 * (ARIA roles and data-* attributes), then falls back to shape-based heuristics
 * (e.g. "a caption row is an element containing an avatar image plus text").
 * When a probe cannot find anything it reports that honestly instead of
 * returning empty data that would read as a measured zero.
 */

/* ------------------------------ captions -------------------------------- */

const CAPTION_CONTAINER_SELECTORS = [
  'div[role="region"][aria-label*="aption" i]',
  'div[aria-label*="aption" i]',
  '[jsname="dsyhDe"]',
  ".a4cQT",
];

export function findCaptionContainer(root: ParentNode = document): HTMLElement | null {
  for (const selector of CAPTION_CONTAINER_SELECTORS) {
    const el = root.querySelector<HTMLElement>(selector);
    if (el) return el;
  }
  return null;
}

export interface CaptionRow {
  /** The element Meet mutates in place while the speaker keeps talking. */
  element: HTMLElement;
  speaker: string;
  text: string;
}

/**
 * A caption row is identified by shape: an avatar image with a short name label
 * and a longer body of spoken text. Walking up from each <img> survives class
 * renames because it depends only on the nesting relationship.
 */
export function parseCaptionRows(container: HTMLElement): CaptionRow[] {
  const rows: CaptionRow[] = [];
  const seen = new Set<HTMLElement>();

  for (const img of Array.from(container.querySelectorAll("img"))) {
    const row = climbToRow(img, container);
    if (!row || seen.has(row)) continue;
    seen.add(row);

    const parsed = parseRow(row, img);
    if (parsed) rows.push(parsed);
  }

  // Some Meet variants render captions without avatars. Fall back to treating
  // direct children that carry text as rows with an unknown speaker.
  if (rows.length === 0) {
    for (const child of Array.from(container.children)) {
      if (!(child instanceof HTMLElement)) continue;
      const text = normalize(child.innerText ?? child.textContent ?? "");
      if (text.length < 2) continue;
      rows.push({ element: child, speaker: "Unknown speaker", text });
    }
  }

  return rows;
}

/**
 * Finds the element that holds one speaker's caption block.
 *
 * Meet nests the avatar and the speaker name in one wrapper and the spoken text
 * in a *sibling* wrapper, so the first ancestor containing text is only the
 * name. The row is the lowest ancestor holding at least two distinct text
 * leaves (name plus utterance).
 */
function climbToRow(img: HTMLElement, container: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = img.parentElement;
  let fallback: HTMLElement | null = null;
  let hops = 0;

  while (node && node !== container && hops < 8) {
    const blocks = countTextLeaves(node);
    if (blocks >= 2) return node;
    if (blocks === 1 && !fallback) fallback = node;
    node = node.parentElement;
    hops += 1;
  }

  return fallback;
}

function countTextLeaves(root: HTMLElement): number {
  let count = 0;
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("*"))) {
    if (el.children.length > 0) continue;
    if (normalize(el.textContent ?? "").length > 0) count += 1;
    if (count >= 2) return count;
  }
  return count;
}

function parseRow(row: HTMLElement, img: HTMLElement): CaptionRow | null {
  const blocks = collectTextBlocks(row);
  if (blocks.length === 0) return null;

  // The speaker label is the short block sharing the avatar's wrapper.
  const avatarWrapper = img.parentElement;
  const speakerBlock =
    blocks.find((b) => avatarWrapper?.contains(b.el) && b.text.length <= 60) ??
    blocks.find((b) => b.text.length <= 60 && b.text.split(/\s+/).length <= 5);

  // The utterance is the longest block that is not the speaker label. Picking
  // "longest overall" would misread a one-word reply as the speaker name.
  const body = blocks
    .filter((b) => b !== speakerBlock)
    .sort((a, b) => b.text.length - a.text.length)[0];

  let speaker = speakerBlock?.text ?? "";
  let text = body?.text ?? "";

  // Single-block rows carry only text, with the speaker implied by the previous row.
  if (!text && speakerBlock) {
    text = speakerBlock.text;
    speaker = "";
  }

  if (speaker && text.startsWith(speaker)) {
    text = normalize(text.slice(speaker.length));
  }

  if (text.length < 2) return null;

  return {
    element: row,
    speaker: speaker || "Unknown speaker",
    text,
  };
}

function collectTextBlocks(row: HTMLElement): Array<{ el: HTMLElement; text: string }> {
  const out: Array<{ el: HTMLElement; text: string }> = [];
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_ELEMENT);
  let node = walker.currentNode as HTMLElement | null;
  while (node) {
    if (node instanceof HTMLElement && node.children.length === 0) {
      const text = normalize(node.innerText ?? node.textContent ?? "");
      if (text.length > 0) out.push({ el: node, text });
    }
    node = walker.nextNode() as HTMLElement | null;
  }
  return out;
}

/**
 * Reads the caption toggle to distinguish "captions are off" from "captions are
 * on but nobody has spoken yet". Without this the panel could sit silently
 * forever while the user assumes it is working.
 */
export function captionsEnabled(): boolean {
  if (findCaptionContainer()) return true;
  const toggle = findCaptionToggle();
  if (!toggle) return false;
  const label = (toggle.getAttribute("aria-label") ?? "").toLowerCase();
  if (label.includes("turn off")) return true;
  const pressed = toggle.getAttribute("aria-pressed");
  return pressed === "true";
}

export function findCaptionToggle(): HTMLElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>("button[aria-label], [role='button'][aria-label]"),
  );
  return (
    candidates.find((el) => /captions|subtitles/i.test(el.getAttribute("aria-label") ?? "")) ?? null
  );
}

/* ------------------------------- roster --------------------------------- */

export interface RosterEntry {
  id: string;
  name: string;
}

/**
 * Reads participants from the video tiles, which carry a stable
 * data-participant-id. Meet virtualizes tiles, so a missing tile does not mean
 * the person left — the caller debounces absence before emitting a leave event.
 */
export function readRoster(): { entries: RosterEntry[]; observable: boolean } {
  const tiles = Array.from(document.querySelectorAll<HTMLElement>("[data-participant-id]"));
  if (tiles.length === 0) {
    return { entries: [], observable: false };
  }

  const byId = new Map<string, RosterEntry>();
  for (const tile of tiles) {
    const id = tile.getAttribute("data-participant-id");
    if (!id) continue;
    const name = readTileName(tile) || id;
    // Prefer the entry that actually resolved a human-readable name.
    const existing = byId.get(id);
    if (!existing || (existing.name === id && name !== id)) {
      byId.set(id, { id, name });
    }
  }

  return { entries: Array.from(byId.values()), observable: byId.size > 0 };
}

function readTileName(tile: HTMLElement): string {
  const selfName = tile.querySelector<HTMLElement>("[data-self-name]");
  if (selfName) {
    const attr = selfName.getAttribute("data-self-name");
    if (attr && attr.trim()) return normalize(attr);
    const text = normalize(selfName.innerText ?? "");
    if (text) return text;
  }

  const aria = tile.getAttribute("aria-label");
  if (aria && aria.trim() && aria.length < 80) return normalize(aria);

  // Fall back to the shortest leaf text in the tile, which is typically the
  // name chip rather than a status string.
  const leaves = Array.from(tile.querySelectorAll<HTMLElement>("div, span"))
    .filter((el) => el.children.length === 0)
    .map((el) => normalize(el.innerText ?? ""))
    .filter((t) => t.length > 1 && t.length < 60);
  leaves.sort((a, b) => a.length - b.length);
  return leaves[0] ?? "";
}

/* -------------------------------- chat ---------------------------------- */

export function findChatContainer(): HTMLElement | null {
  const region = document.querySelector<HTMLElement>(
    'div[role="region"][aria-label*="hat" i], div[aria-label*="In-call messages" i]',
  );
  if (region) return region;
  return document.querySelector<HTMLElement>('[jsname="xySENc"]');
}

/** Counts chat message bubbles, used to detect new messages between polls. */
export function readChatMessageCount(): { count: number; observable: boolean } {
  const container = findChatContainer();
  if (!container) return { count: 0, observable: false };
  const messages = container.querySelectorAll('[data-message-id], [jsname="dTKtvb"]');
  if (messages.length > 0) return { count: messages.length, observable: true };
  // Chat panel open but empty is still observable.
  return { count: 0, observable: true };
}

/* ----------------------------- hand raises ------------------------------ */

/** Returns the names of participants currently showing a raised hand. */
export function readRaisedHands(): { names: string[]; observable: boolean } {
  const nodes = Array.from(
    document.querySelectorAll<HTMLElement>("[aria-label], [data-tooltip]"),
  ).filter((el) => {
    const label = `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("data-tooltip") ?? ""}`;
    // Meet phrases this both ways round ("raised their hand" / "has their hand
    // raised"), so both orderings must match.
    return /raised (?:their )?hand|hand (?:is )?raised|hand up\b/i.test(label);
  });

  const selfToggle = Array.from(document.querySelectorAll<HTMLElement>("button[aria-label]")).some(
    (el) => /raise hand|lower hand/i.test(el.getAttribute("aria-label") ?? ""),
  );

  const names = new Set<string>();
  for (const node of nodes) {
    const label = `${node.getAttribute("aria-label") ?? ""} ${node.getAttribute("data-tooltip") ?? ""}`;
    const match = label.match(/^(.{1,60}?)\s+(?:has|raised)/i);
    const tile = node.closest<HTMLElement>("[data-participant-id]");
    const name = normalize(match?.[1] ?? "") || (tile ? readTileName(tile) : "");
    if (name) names.add(name);
  }

  return { names: Array.from(names), observable: selfToggle || nodes.length > 0 };
}

/* ----------------------------- presentation ----------------------------- */

export function isSomeonePresenting(): boolean {
  return Array.from(document.querySelectorAll<HTMLElement>("[aria-label], [data-tooltip]")).some(
    (el) => {
      const label = `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("data-tooltip") ?? ""}`;
      return /is presenting|presenting to everyone|you are presenting/i.test(label);
    },
  );
}

/* ------------------------------- meeting -------------------------------- */

export function readMeetingCode(): string {
  const match = location.pathname.match(/([a-z]{3}-[a-z]{4}-[a-z]{3})/i);
  if (match?.[1]) return match[1];
  return location.pathname.replace(/^\//, "") || "unknown";
}

export function readMeetingTitle(): string {
  const raw = normalize(document.title.replace(/^Meet\s*[–—-]\s*/i, ""));
  const code = readMeetingCode();
  if (!raw || raw.toLowerCase() === "meet") return `Google Meet ${code}`;
  if (raw === code) return `Google Meet ${code}`;
  return raw;
}

/** True once the local user is actually in the call rather than the lobby. */
export function isInCall(): boolean {
  if (document.querySelector("[data-participant-id]")) return true;
  return Array.from(document.querySelectorAll<HTMLElement>("button[aria-label]")).some((el) =>
    /leave call|hang up/i.test(el.getAttribute("aria-label") ?? ""),
  );
}

export function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
