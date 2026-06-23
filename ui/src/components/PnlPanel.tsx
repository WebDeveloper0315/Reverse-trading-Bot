import { useEffect, useRef } from "react";
import type { PnlSnapshot } from "../types";
import { clock, money, signClass, signed } from "../format";

function Sparkline({ points }: { points: { t: number; net: number }[] }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth || 140;
    const h = 64;
    cv.width = w * dpr;
    cv.height = h * dpr;
    cv.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!points || points.length < 1) {
      ctx.fillStyle = "rgba(133,149,173,.5)";
      ctx.font = "11px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("PnL curve", w / 2, h / 2);
      return;
    }

    const pad = 4;
    const series = [{ t: 0, net: 0 }, ...points];
    const vals = series.map((p) => p.net);
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    const x = (i: number) => pad + ((w - 2 * pad) * i) / (series.length - 1);
    const y = (v: number) => h - pad - ((h - 2 * pad) * (v - min)) / (max - min);

    if (min < 0 && max > 0) {
      ctx.strokeStyle = "rgba(255,255,255,.12)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(0, y(0));
      ctx.lineTo(w, y(0));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const end = vals[vals.length - 1];
    const color = end > 0 ? "#2ee6a6" : end < 0 ? "#ff5d73" : "#8595ad";

    ctx.beginPath();
    series.forEach((p, i) => (i === 0 ? ctx.moveTo(x(i), y(p.net)) : ctx.lineTo(x(i), y(p.net))));
    ctx.lineTo(x(series.length - 1), h - pad);
    ctx.lineTo(x(0), h - pad);
    ctx.closePath();
    ctx.fillStyle = end >= 0 ? "rgba(46,230,166,.12)" : "rgba(255,93,115,.12)";
    ctx.fill();

    ctx.beginPath();
    series.forEach((p, i) => (i === 0 ? ctx.moveTo(x(i), y(p.net)) : ctx.lineTo(x(i), y(p.net))));
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [points]);

  return <canvas ref={ref} className="spark-canvas" />;
}

export function PnlPanel({ data, currency }: { data: PnlSnapshot | null; currency: string }) {
  const p = data?.pnl;
  const settled = data?.settledWindows ?? [];
  const decided = (p?.wins ?? 0) + (p?.losses ?? 0);
  const cur = currency || "USDC";

  return (
    <div>
      <div className="section-title">
        Profit &amp; Loss <span className="count">{p?.settledWindowsCount ?? 0} settled</span>
        <span className="line" />
      </div>
      <div className="card pnl">
        <div className="hero">
          <div className="net">
            <span className="lbl">Net realized PnL</span>
            <span className={`amt mono ${signClass(p?.netPnl ?? 0)}`}>{signed(p?.netPnl ?? 0, cur)}</span>
            <span className="sub">
              {p && p.settledWindowsCount > 0
                ? `${p.settledWindowsCount} window${p.settledWindowsCount === 1 ? "" : "s"} resolved`
                : "no settled windows yet"}
            </span>
          </div>
          <div className="ret">
            <div className={`big mono ${signClass(p?.realizedReturnPct ?? 0)}`}>
              {(p?.realizedReturnPct ?? 0) >= 0 ? "+" : ""}
              {(p?.realizedReturnPct ?? 0).toFixed(1)}%
            </div>
            <div className="lbl">return on stake</div>
          </div>
          <div className="spark">
            <Sparkline points={data?.pnlTimeline ?? []} />
          </div>
        </div>

        <div className="wr">
          <div className="bar">
            <div className="w" style={{ width: `${decided > 0 ? ((p?.wins ?? 0) / decided) * 100 : 0}%` }} />
            <div className="l" style={{ width: `${decided > 0 ? ((p?.losses ?? 0) / decided) * 100 : 0}%` }} />
          </div>
          <div className="legend">
            <span><b className="win">{p?.wins ?? 0}</b> wins</span>
            <span className="mono">{decided > 0 ? `${Math.round((p?.winRate ?? 0) * 100)}% win rate` : "— win rate"}</span>
            <span><b className="loss">{p?.losses ?? 0}</b> losses</span>
          </div>
        </div>

        <div className="pnl-tiles">
          <Tile label="Staked (settled)" value={`${money(p?.totalStaked ?? 0)} ${cur}`} />
          <Tile label="Returned" value={`${money(p?.totalReturned ?? 0)} ${cur}`} />
          <Tile label="Open exposure" value={`${money(p?.openStaked ?? 0)} ${cur}`} />
          <Tile
            label="Best / Worst"
            value={
              p && p.settledWindowsCount > 0 ? (
                <>
                  <span className="pos">{signed(p.best, cur)}</span> / <span className="neg">{signed(p.worst, cur)}</span>
                </>
              ) : (
                "—"
              )
            }
            small
          />
        </div>

        <div className="scroll" style={{ maxHeight: 280, marginTop: 6 }}>
          <table>
            <thead>
              <tr>
                <th>Closed</th>
                <th>Market</th>
                <th>Won</th>
                <th>Your legs</th>
                <th className="num">Staked</th>
                <th className="num">Returned</th>
                <th className="num">Net</th>
              </tr>
            </thead>
            <tbody>
              {settled.length === 0 ? (
                <tr>
                  <td colSpan={7} className="pnl-empty">
                    No windows have resolved yet. Positions settle ~1 min after each 15-minute window closes.
                  </td>
                </tr>
              ) : (
                settled.map((w) => (
                  <tr key={`${w.slug}-${w.at}`}>
                    <td className="mono" style={{ color: "var(--faint)" }}>{clock(w.at)}</td>
                    <td>
                      {w.asset} · <span className="ellipsis-inline">{w.title.replace(/^.*Up or Down - /, "")}</span>
                    </td>
                    <td><b>{w.winningOutcome}</b></td>
                    <td>
                      {w.legs.map((l, i) => (
                        <span key={i} className={`legbadge ${l.won ? "win" : "loss"}`}>
                          {l.won ? "W" : "L"} {l.outcome} <span className="k">{l.kind === "cheap" ? "rev" : "hdg"}</span>
                        </span>
                      ))}
                    </td>
                    <td className="num mono">{money(w.staked)}</td>
                    <td className="num mono">{money(w.returned)}</td>
                    <td className={`num mono ${signClass(w.net)}`}>{signed(w.net, cur)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value, small }: { label: string; value: React.ReactNode; small?: boolean }) {
  return (
    <div className="tile">
      <div className="tl">{label}</div>
      <div className="tv mono" style={small ? { fontSize: 13 } : undefined}>{value}</div>
    </div>
  );
}
