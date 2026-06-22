import type { MarketWatch as Watch } from "../types";
import { cents } from "../format";

export function MarketWatch({ watch }: { watch: Watch[] }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Live markets</h2>
        <span className="muted">{watch.length} in window</span>
      </div>
      {watch.length === 0 ? (
        <p className="empty">No markets currently in the trading window.</p>
      ) : (
        <div className="watch-list">
          {watch.map((m) => (
            <div className="watch-card" key={m.slug}>
              <div className="watch-top">
                <span className="watch-title">{m.title}</span>
                <span className="watch-clock">{m.minutesLeft.toFixed(1)}m left</span>
              </div>
              <div className="watch-books">
                {m.books.map((b) => (
                  <div className="book" key={b.outcome}>
                    <span className="book-outcome">{b.outcome}</span>
                    <span className="book-prices">
                      <em>bid</em> {cents(b.bestBid)} <em>ask</em> {cents(b.bestAsk)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
