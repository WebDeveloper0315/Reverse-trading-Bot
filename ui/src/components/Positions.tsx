import { useEffect, useState } from "react";
import { api } from "../api";
import type { PositionsSummary } from "../types";
import { cents, usd } from "../format";

export function Positions({ signature }: { signature: string }) {
  const [data, setData] = useState<PositionsSummary | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => api.positions().then((r) => alive && setData(r)).catch(() => undefined);
    load();
    const id = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
    // re-fetch promptly when order counts change
  }, [signature]);

  return (
    <div>
      <div className="section-title">
        Positions &amp; PnL
        {data?.available && (
          <span className={`count ${data.totalPnl >= 0 ? "ok" : "warn"}`}>
            {usd(data.totalPnl)} · {usd(data.totalValue)}
          </span>
        )}
        <span className="line" />
      </div>
      <div className="card tablecard">
        {!data ? (
          <div className="empty" style={{ padding: 18 }}>Loading…</div>
        ) : !data.available ? (
          <div className="empty" style={{ padding: 18 }}>{data.note ?? "Positions unavailable."}</div>
        ) : data.positions.length === 0 ? (
          <div className="empty" style={{ padding: 18 }}>No open positions.</div>
        ) : (
          <div className="scroll" style={{ maxHeight: 260 }}>
            <table>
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
                    <td className="num mono">{p.size.toFixed(0)}</td>
                    <td className="num mono">{cents(p.avgPrice)}</td>
                    <td className="num mono">{cents(p.curPrice)}</td>
                    <td className="num mono">{usd(p.value)}</td>
                    <td className={`num mono ${p.pnl >= 0 ? "ok" : "warn"}`}>{usd(p.pnl)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
