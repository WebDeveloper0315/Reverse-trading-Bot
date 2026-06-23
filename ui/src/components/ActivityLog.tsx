import { useEffect, useRef } from "react";
import type { LogEvent, LogLevel } from "../types";
import { clock } from "../format";

// Map engine log levels/events onto the reference's coloured bars.
function rowClass(l: LogEvent): "info" | "success" | "warn" | "error" {
  if (l.level === "error") return "error";
  if (l.level === "warn") return "warn";
  if (l.event === "order.live" || l.event === "engine.started") return "success";
  return "info";
}

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

export function ActivityLog({ logs }: { logs: LogEvent[] }) {
  const ref = useRef<HTMLDivElement>(null);
  // Newest first, like the reference feed.
  const shown = [...logs].filter((l) => LEVEL_ORDER[l.level] >= 1).reverse();

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [logs.length]);

  return (
    <div>
      <div className="section-title">
        Activity Log <span className="count">{shown.length}</span>
        <span className="line" />
      </div>
      <div className="card logcard">
        <div className="logfeed" ref={ref}>
          {shown.length === 0 ? (
            <div className="empty" style={{ padding: 20 }}>No events yet.</div>
          ) : (
            shown.map((l, i) => (
              <div className={`logrow ${rowClass(l)}`} key={`${l.ts}-${i}`}>
                <div className="lb" />
                <div className="lt mono">{clock(l.ts)}</div>
                <div className="lm">
                  <div className="msg">{l.message}</div>
                  {l.data && <div className="data mono">{JSON.stringify(l.data)}</div>}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
