import { useEffect, useState } from "react";
import { api } from "../api";
import type { PositionsSummary } from "../types";
import { cents, usd } from "../format";

export function Positions() {
  const [data, setData] = useState<PositionsSummary | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await api.positions();
        if (alive) {
          setData(res);
          setErr(null);
        }
      } catch (e) {
        if (alive) setErr(e instanceof Error ? e.message : String(e));
      }
    };
    load();
    const id = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Positions & PnL</h2>
        {data?.available && (
          <span className={`pnl ${data.totalPnl >= 0 ? "ok" : "warn"}`}>
            {usd(data.totalPnl)} · {usd(data.totalValue)} value
          </span>
        )}
      </div>

      {err && <p className="error-line">{err}</p>}
      {data && !data.available && <p className="empty">{data.note ?? "Positions unavailable."}</p>}

      {data?.available && data.positions.length === 0 && (
        <p className="empty">No open positions.</p>
      )}

      {data?.available && data.positions.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Market</th>
              <th>Side</th>
              <th className="num">Size</th>
              <th className="num">Avg</th>
              <th className="num">Now</th>
              <th className="num">Value</th>
              <th className="num">PnL</th>
            </tr>
          </thead>
          <tbody>
            {data.positions.map((p) => (
              <tr key={p.tokenId}>
                <td className="ellipsis" title={p.title}>{p.title || "—"}</td>
                <td>{p.outcome || "—"}</td>
                <td className="num">{p.size.toFixed(0)}</td>
                <td className="num">{cents(p.avgPrice)}</td>
                <td className="num">{cents(p.curPrice)}</td>
                <td className="num">{usd(p.value)}</td>
                <td className={`num ${p.pnl >= 0 ? "ok" : "warn"}`}>{usd(p.pnl)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
