import { useEffect, useMemo, useRef, useState } from "react";
import type { LogEvent } from "../types";
import { clock } from "../format";

const FILTERS: Array<{ key: "important" | "all"; label: string }> = [
  { key: "important", label: "Important" },
  { key: "all", label: "All" },
];

const IMPORTANT = new Set([
  "engine.started",
  "engine.stopped",
  "engine.killed",
  "order.live",
  "order.failed",
  "order.capped",
  "config.updated",
  "server.listening",
  "scan.error",
  "boot",
  "fatal",
]);

export function LogFeed({ logs }: { logs: LogEvent[] }) {
  const [filter, setFilter] = useState<"important" | "all">("important");
  const [follow, setFollow] = useState(true);
  const bodyRef = useRef<HTMLDivElement>(null);

  const shown = useMemo(
    () => (filter === "all" ? logs : logs.filter((l) => IMPORTANT.has(l.event) || l.level === "error")),
    [logs, filter],
  );

  useEffect(() => {
    if (follow && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [shown, follow]);

  return (
    <section className="panel logfeed">
      <div className="panel-head">
        <h2>Status feed</h2>
        <div className="log-controls">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              className={`chip ${filter === f.key ? "active" : ""}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
          <label className="follow">
            <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
            follow
          </label>
        </div>
      </div>
      <div className="log-body" ref={bodyRef}>
        {shown.length === 0 ? (
          <p className="empty">No events yet.</p>
        ) : (
          shown.map((l, i) => (
            <div className={`log-line lvl-${l.level}`} key={`${l.ts}-${i}`}>
              <span className="log-time">{clock(l.ts)}</span>
              <span className={`log-tag tag-${l.level}`}>{l.event}</span>
              <span className="log-msg">{l.message}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
