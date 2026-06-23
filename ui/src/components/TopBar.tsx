import { useState } from "react";
import { api } from "../api";
import type { EngineStatus, TimeStatus } from "../types";
import { clock, dur } from "../format";

export function TopBar({
  status,
  time,
  connected,
  serverNow,
}: {
  status: EngineStatus | null;
  time: TimeStatus | null;
  connected: boolean;
  serverNow: number;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const running = status?.state === "running";
  const dryRun = status?.dryRun ?? true;

  const run = async (action: "start" | "stop" | "kill" | "reset") => {
    if (action === "kill" && !window.confirm("Emergency stop — halt all order posting now?")) return;
    if (action === "reset" && !window.confirm("Reset session? This clears counters and order history.")) return;
    setBusy(action);
    try {
      await api.control(action);
    } catch {
      /* surfaced in the activity log */
    } finally {
      setBusy(null);
    }
  };

  return (
    <header className="topbar">
      <div className="brand">
        <div className="logo">⇄</div>
        <div>
          <h1>Reverse Trading Bot</h1>
          <div className="sub">Polymarket · 15m BTC/ETH Up-or-Down</div>
        </div>
      </div>

      <span className={`badge ${dryRun ? "dry" : "live"}`}>
        <span className="dot" />
        {dryRun ? "DRY RUN" : "LIVE"}
      </span>
      <span className={`runpill ${running ? "on" : "off"}`}>
        <span className="dot" />
        {status?.state ?? "idle"}
      </span>

      <div className="btn-row">
        <button className="btn start" disabled={running || busy !== null} onClick={() => run("start")}>
          <span className="ic">▶</span>Start
        </button>
        <button className="btn stop" disabled={!running || busy !== null} onClick={() => run("stop")}>
          <span className="ic">■</span>Stop
        </button>
        <button className="btn ghost" disabled={busy !== null} onClick={() => run("reset")} title="Clear counters & order history">
          <span className="ic">↺</span>Reset
        </button>
        <button className="btn kill" disabled={busy !== null} onClick={() => run("kill")} title="Emergency stop">
          <span className="ic">⨯</span>Kill
        </button>
      </div>

      <div className="spacer" />

      <div className="topmeta">
        <div className="item">
          <div className="k">Uptime</div>
          <div className="v mono">{status?.startedAt ? dur(serverNow - status.startedAt) : "—"}</div>
        </div>
        <div className="item">
          <div className="k">Clock (synced)</div>
          <div className="v mono">{clock(serverNow)}</div>
        </div>
        <div className="item">
          <div className="k">Offset</div>
          <div className={`v mono ${time?.synced ? "ok" : "warn"}`}>
            {time?.synced ? `${time.offsetMs >= 0 ? "+" : ""}${time.offsetMs}ms` : "—"}
          </div>
        </div>
      </div>

      <div className={`conn ${connected ? "online" : "offline"}`}>
        <span className="dot" />
        {connected ? "live" : "reconnecting…"}
      </div>
    </header>
  );
}
