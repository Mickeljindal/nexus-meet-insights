import { useCallback, useEffect, useRef, useState } from "react";
import { PANEL_PORT, type PanelMessage, type WorkerMessage } from "../lib/messages";
import type { Cue, LiveSession } from "../lib/live-session";

const REFRESH_MS = 1_500;

export interface LiveSessionApi {
  session: LiveSession | null;
  connected: boolean;
  noMeet: boolean;
  /** Local clock so elapsed time advances between worker pushes. */
  nowMs: number;
  exported: string | null;
  pause: () => void;
  resume: () => void;
  end: () => void;
  reset: () => void;
  setCue: (cueId: string, patch: Partial<Pick<Cue, "confirmed" | "dismissed">>) => void;
  exportSession: () => void;
  clearExported: () => void;
}

export function useLiveSession(): LiveSessionApi {
  const [session, setSession] = useState<LiveSession | null>(null);
  const [connected, setConnected] = useState(false);
  const [noMeet, setNoMeet] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [exported, setExported] = useState<string | null>(null);
  const portRef = useRef<chrome.runtime.Port | null>(null);

  const post = useCallback((message: PanelMessage) => {
    try {
      portRef.current?.postMessage(message);
    } catch {
      /* worker recycled; the reconnect effect re-establishes the port */
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | undefined;

    function connect() {
      if (disposed) return;
      const port = chrome.runtime.connect({ name: PANEL_PORT });
      portRef.current = port;
      setConnected(true);

      port.onMessage.addListener((message: WorkerMessage) => {
        if (message.type === "worker/session") {
          setSession(message.session);
          setNoMeet(false);
        } else if (message.type === "worker/no-meet") {
          setNoMeet(true);
          setSession(null);
        } else if (message.type === "worker/exported") {
          setExported(message.payload);
        }
      });

      port.onDisconnect.addListener(() => {
        portRef.current = null;
        setConnected(false);
        // MV3 tears the worker down when idle; reconnect so the panel recovers.
        reconnectTimer = window.setTimeout(connect, 500);
      });

      port.postMessage({ type: "panel/subscribe" } satisfies PanelMessage);
    }

    connect();

    const poll = window.setInterval(() => {
      setNowMs(Date.now());
      post({ type: "panel/subscribe" });
    }, REFRESH_MS);

    return () => {
      disposed = true;
      window.clearInterval(poll);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      portRef.current?.disconnect();
    };
  }, [post]);

  return {
    session,
    connected,
    noMeet,
    nowMs,
    exported,
    pause: () => post({ type: "panel/pause" }),
    resume: () => post({ type: "panel/resume" }),
    end: () => post({ type: "panel/end" }),
    reset: () => post({ type: "panel/reset" }),
    setCue: (cueId, patch) => post({ type: "panel/cue", cueId, patch }),
    exportSession: () => post({ type: "panel/export" }),
    clearExported: () => setExported(null),
  };
}
