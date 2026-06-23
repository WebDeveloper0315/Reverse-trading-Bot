import { useCallback, useEffect, useRef, useState } from "react";
import type {
  EngineStatus,
  LogEvent,
  MarketWatch,
  PlacedOrderRecord,
  PnlSnapshot,
  PositionsSummary,
  RuntimeConfig,
  TimeStatus,
} from "./types";

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await res.json();
  if (!res.ok) throw new Error((body && body.error) || `HTTP ${res.status}`);
  return body as T;
}

export const api = {
  control: (action: "start" | "stop" | "kill" | "reset") =>
    jsonFetch<{ ok: boolean; status: EngineStatus }>("/api/control", {
      method: "POST",
      body: JSON.stringify({ action }),
    }),
  updateConfig: (patch: Partial<RuntimeConfig>) =>
    jsonFetch<{ ok: boolean; config: RuntimeConfig; error?: string }>("/api/config", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  positions: () => jsonFetch<PositionsSummary>("/api/positions"),
  history: () => jsonFetch<PlacedOrderRecord[]>("/api/history"),
};

export interface BotState {
  connected: boolean;
  status: EngineStatus | null;
  time: TimeStatus | null;
  config: RuntimeConfig | null;
  watch: MarketWatch[];
  logs: LogEvent[];
  pnl: PnlSnapshot | null;
}

const MAX_LOGS = 400;

/** Single WebSocket connection feeding live status, watch list and log stream. */
export function useBot(): BotState & { setConfig: (c: RuntimeConfig) => void } {
  const [state, setState] = useState<BotState>({
    connected: false,
    status: null,
    time: null,
    config: null,
    watch: [],
    logs: [],
    pnl: null,
  });
  const wsRef = useRef<WebSocket | null>(null);

  const setConfig = useCallback((config: RuntimeConfig) => {
    setState((s) => ({ ...s, config }));
  }, []);

  useEffect(() => {
    let closed = false;
    let retry: number | undefined;

    const connect = () => {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${proto}://${location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => setState((s) => ({ ...s, connected: true }));
      ws.onclose = () => {
        setState((s) => ({ ...s, connected: false }));
        if (!closed) retry = window.setTimeout(connect, 1500);
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "snapshot") {
          setState((s) => ({
            ...s,
            status: msg.status,
            time: msg.time,
            config: msg.config,
            watch: msg.watch ?? [],
            logs: (msg.logs ?? []).slice(-MAX_LOGS),
            pnl: msg.pnl ?? null,
          }));
        } else if (msg.type === "status") {
          setState((s) => ({
            ...s,
            status: msg.status,
            time: msg.time,
            watch: msg.watch ?? s.watch,
            pnl: msg.pnl ?? s.pnl,
          }));
        } else if (msg.type === "log") {
          setState((s) => ({ ...s, logs: [...s.logs, msg.entry].slice(-MAX_LOGS) }));
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (retry) window.clearTimeout(retry);
      wsRef.current?.close();
    };
  }, []);

  return { ...state, setConfig };
}
