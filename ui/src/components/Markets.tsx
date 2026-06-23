import type { BookView, MarketWatch } from "../types";
import { cents, pad } from "../format";

function assetFromSlug(slug: string): string {
  const l = slug.toLowerCase();
  if (l.startsWith("btc")) return "BTC";
  if (l.startsWith("eth")) return "ETH";
  return (l.split("-")[0] || "?").toUpperCase();
}

function Book({ b }: { b: BookView }) {
  const roleCls = b.role ?? "";
  const bid = b.bestBid != null ? b.bestBid * 100 : null;
  const ask = b.bestAsk != null ? b.bestAsk * 100 : null;
  return (
    <div className={`book ${roleCls}`}>
      <div className="bhead">
        <span className="outcome">{b.outcome}</span>
        {b.role && <span className={`role-tag ${b.role}`}>{b.role}</span>}
      </div>
      <div className="quote">
        <div className="q bid">
          <div className="ql">bid</div>
          <div className="qv mono">{cents(b.bestBid)}</div>
        </div>
        <div className="q ask">
          <div className="ql">ask</div>
          <div className="qv mono">{cents(b.bestAsk)}</div>
        </div>
      </div>
      {bid != null && ask != null && (
        <div className="spreadbar">
          <div className="fill" style={{ left: `${Math.min(bid, ask)}%`, width: `${Math.abs(ask - bid)}%` }} />
          <div className="mark" style={{ left: `${bid}%` }} />
          <div className="mark" style={{ left: `${ask}%` }} />
        </div>
      )}
    </div>
  );
}

export function Markets({ watch, serverNow }: { watch: MarketWatch[]; serverNow: number }) {
  return (
    <div>
      <div className="section-title">
        Active Markets <span className="count">{watch.length}</span>
        <span className="line" />
      </div>
      {watch.length === 0 ? (
        <div className="card empty">
          <div className="big">🛰️</div>
          No markets in the trading window right now.
          <br />
          <span style={{ fontSize: 12, color: "var(--faint)" }}>
            The bot keeps polling — cards appear as 15-minute windows open.
          </span>
        </div>
      ) : (
        <div className="markets">
          {watch.map((m) => {
            const total = (m.windowEnd - m.windowStart) * 1000;
            const elapsed = serverNow - m.windowStart * 1000;
            const pct = Math.max(0, Math.min(100, (elapsed / total) * 100));
            const leftS = Math.max(0, Math.floor((m.windowEnd * 1000 - serverNow) / 1000));
            const mm = Math.floor(leftS / 60);
            const ss = leftS % 60;
            const asset = assetFromSlug(m.slug);
            const cls = asset === "BTC" || asset === "ETH" ? asset : "def";
            return (
              <div className="card market" key={m.slug}>
                <div className="mhead">
                  <div className={`asset ${cls}`}>{asset}</div>
                  <div>
                    <div className="mtitle">{m.title}</div>
                    <div className="mslug mono">{m.slug}</div>
                  </div>
                  <div className="countdown">
                    <div className={`t mono ${leftS <= 120 ? "urgent" : ""}`}>
                      {pad(mm)}:{pad(ss)}
                    </div>
                    <div className="lbl">to close</div>
                  </div>
                </div>
                <div className="windowbar">
                  <div style={{ width: `${pct}%` }} />
                </div>
                <div className="books">
                  {m.books.map((b) => (
                    <Book key={b.outcome} b={b} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
