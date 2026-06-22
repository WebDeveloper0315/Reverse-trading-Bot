import { useState } from "react";
import { api } from "../api";
import type { EngineStatus } from "../types";

export function Controls({ status }: { status: EngineStatus | null }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const running = status?.state === "running";

  const run = async (action: "start" | "stop" | "kill") => {
    if (action === "kill" && !window.confirm("Emergency stop — halt all order posting now?")) {
      return;
    }
    setBusy(action);
    setErr(null);
    try {
      await api.control(action);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="panel controls">
      <div className="control-buttons">
        <button
          className="btn btn-start"
          disabled={running || busy !== null}
          onClick={() => run("start")}
        >
          {busy === "start" ? "Starting…" : "▶ Start"}
        </button>
        <button
          className="btn btn-stop"
          disabled={!running || busy !== null}
          onClick={() => run("stop")}
        >
          {busy === "stop" ? "Stopping…" : "■ Stop"}
        </button>
        <button
          className="btn btn-kill"
          disabled={busy !== null}
          onClick={() => run("kill")}
        >
          {busy === "kill" ? "…" : "⨯ Kill switch"}
        </button>
      </div>
      <div className="control-counters">
        <span>
          Placed <strong>{status?.ordersPlaced ?? 0}</strong>
        </span>
        <span>
          Failed <strong className={status?.ordersFailed ? "warn" : ""}>{status?.ordersFailed ?? 0}</strong>
        </span>
        <span>
          Active markets <strong>{status?.activeMarkets ?? 0}</strong>
        </span>
        <span>
          Tracked keys <strong>{status?.trackedKeys ?? 0}</strong>
        </span>
      </div>
      {err && <div className="error-line">{err}</div>}
    </section>
  );
}
