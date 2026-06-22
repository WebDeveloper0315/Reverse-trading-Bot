import type { EngineStatus, TimeStatus } from "../types";
import { ago, clock, usd } from "../format";

const STATE_LABEL: Record<string, string> = {
  idle: "Idle",
  running: "Running",
  stopped: "Stopped",
  killed: "Killed",
};

export function StatusHeader({
  status,
  time,
  connected,
}: {
  status: EngineStatus | null;
  time: TimeStatus | null;
  connected: boolean;
}) {
  const state = status?.state ?? "idle";
  const serverNow = status ? clock(status.serverTime) : "—";
  const offset = time ? time.offsetMs : null;
  const synced = time?.synced ?? false;

  return (
    <header className="header">
      <div className="brand">
        <span className="logo">↻</span>
        <div>
          <h1>Reverse Bot</h1>
          <span className="subtitle">Polymarket 15m BTC/ETH control</span>
        </div>
      </div>

      <div className="header-stats">
        <div className={`pill state-${state}`}>
          <span className="dot" />
          {STATE_LABEL[state]}
        </div>
        <div className={`pill ${status?.dryRun ? "mode-dry" : "mode-live"}`}>
          {status?.dryRun ? "PAPER" : "LIVE"}
        </div>
        <div className="metric">
          <label>Server clock</label>
          <strong>{serverNow}</strong>
        </div>
        <div className="metric">
          <label>Clock sync</label>
          <strong className={synced ? "ok" : "warn"}>
            {synced ? `${offset! >= 0 ? "+" : ""}${offset}ms` : "unsynced"}
          </strong>
        </div>
        <div className="metric">
          <label>Spent today</label>
          <strong>{usd(status?.spentTodayUsdc ?? 0)}</strong>
        </div>
        <div className="metric">
          <label>Last scan</label>
          <strong>{ago(status?.lastScanAt ?? null)}</strong>
        </div>
        <div className={`conn ${connected ? "online" : "offline"}`}>
          {connected ? "● connected" : "○ reconnecting"}
        </div>
      </div>
    </header>
  );
}
