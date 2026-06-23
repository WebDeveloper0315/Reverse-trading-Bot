import type { PlacedOrderRecord } from "../types";
import { cents, clock, usd } from "../format";

export function OrdersTable({ orders }: { orders: PlacedOrderRecord[] }) {
  return (
    <div>
      <div className="section-title">
        Recent Orders <span className="count">{orders.length}</span>
        <span className="line" />
      </div>
      <div className="card tablecard">
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Kind</th>
                <th>Market</th>
                <th>Outcome</th>
                <th className="num">Price</th>
                <th className="num">Size</th>
                <th className="num">USDC</th>
                <th className="num">Payout</th>
                <th className="num">Return</th>
                <th>Mode</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: "center", color: "var(--muted)", padding: 26 }}>
                    No orders yet — waiting for opportunities.
                  </td>
                </tr>
              ) : (
                orders.map((o) => {
                  const ret = Math.round((1 / Math.max(o.price, 0.0001) - 1) * 100);
                  return (
                    <tr key={o.id} className={o.status === "failed" ? "row-fail" : ""}>
                      <td className="mono" style={{ color: "var(--faint)" }}>{clock(o.ts)}</td>
                      <td><span className={`pill ${o.kind}`}>{o.kind}</span></td>
                      <td className="ellipsis" title={o.market}>{o.market}</td>
                      <td><b>{o.outcome}</b></td>
                      <td className="num mono">{cents(o.price)}</td>
                      <td className="num mono">{o.size}</td>
                      <td className="num mono">{usd(o.notionalUsdc)}</td>
                      <td className="num mono">{usd(o.size)}</td>
                      <td className="num mono ret-pos">+{ret}%</td>
                      <td>
                        {o.status === "failed" ? (
                          <span className="pill real" title={o.error}>failed</span>
                        ) : o.dryRun ? (
                          <span className="pill dry">dry</span>
                        ) : (
                          <span className="pill real">live</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
