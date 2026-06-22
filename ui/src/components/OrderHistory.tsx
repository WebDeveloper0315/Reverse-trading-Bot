import { useEffect, useState } from "react";
import { api } from "../api";
import type { EngineStatus, PlacedOrderRecord } from "../types";
import { cents, time, usd } from "../format";

/** Re-fetch order history whenever the placed/failed counters change. */
export function OrderHistory({ status }: { status: EngineStatus | null }) {
  const [orders, setOrders] = useState<PlacedOrderRecord[]>([]);
  const signature = `${status?.ordersPlaced ?? 0}:${status?.ordersFailed ?? 0}`;

  useEffect(() => {
    let alive = true;
    api
      .history()
      .then((res) => alive && setOrders(res))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [signature]);

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Order history</h2>
        <span className="muted">{orders.length}</span>
      </div>
      {orders.length === 0 ? (
        <p className="empty">No orders yet.</p>
      ) : (
        <div className="scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Kind</th>
                <th>Market</th>
                <th>Side</th>
                <th className="num">Price</th>
                <th className="num">Size</th>
                <th className="num">USDC</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className={o.status === "failed" ? "row-fail" : ""}>
                  <td>{time(o.ts)}</td>
                  <td>
                    <span className={`tag tag-${o.kind}`}>{o.kind}</span>
                  </td>
                  <td className="ellipsis" title={o.market}>{o.market}</td>
                  <td>{o.outcome}</td>
                  <td className="num">{cents(o.price)}</td>
                  <td className="num">{o.size}</td>
                  <td className="num">{usd(o.notionalUsdc)}</td>
                  <td>
                    {o.status === "failed" ? (
                      <span className="warn" title={o.error}>failed</span>
                    ) : o.dryRun ? (
                      <span className="muted">paper</span>
                    ) : (
                      <span className="ok">live</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
