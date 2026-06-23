import type { EngineStatus } from "../types";
import { money, signClass } from "../format";

export function Kpis({
  status,
  currency,
  bankroll,
}: {
  status: EngineStatus | null;
  currency: string;
  bankroll: number;
}) {
  const cur = currency || "USDC";
  const net = status?.netPnlUsdc ?? 0;
  const remaining = status?.bankrollRemainingUsdc ?? -1;
  const capped = bankroll > 0 && remaining >= 0;
  const payout = status?.openPotentialPayout ?? 0;
  const exposure = status?.openExposureUsdc ?? 0;
  const roi = exposure > 0 ? payout / exposure : 0;

  return (
    <div className="kpis">
      <Card glow="rgba(46,230,166,.18)" label="Active Markets" value={status?.activeMarkets ?? 0} sub="in trading window" />
      <Card
        glow="rgba(79,157,255,.18)"
        label="Orders Placed"
        value={status?.ordersPlaced ?? 0}
        chips={
          <>
            <span className="chip cheap">{status?.cheapOrders ?? 0} cheap</span>
            <span className="chip hedge">{status?.hedgeOrders ?? 0} hedge</span>
          </>
        }
      />
      <Card
        glow="rgba(46,230,166,.2)"
        label="Net PnL (realized)"
        value={`${net >= 0 ? "+" : "-"}${money(Math.abs(net))} ${cur}`}
        valueClass={signClass(net)}
        sub={`${status?.totalReturnedUsdc != null ? money(status.totalReturnedUsdc) : 0} ${cur} returned`}
        mono
      />
      <Card glow="rgba(255,176,32,.18)" label="Open Exposure" value={`${money(exposure)} ${cur}`} sub="staked, unsettled" mono />
      <Card
        glow="rgba(124,108,255,.2)"
        label="Bankroll Left"
        value={capped ? `${money(remaining)} ${cur}` : "∞"}
        sub={capped ? `of ${money(bankroll)} ${cur}` : "no cap set"}
        mono
        meter={capped ? Math.max(0, Math.min(100, (remaining / bankroll) * 100)) : null}
      />
      <Card glow="rgba(79,157,255,.18)" label="Potential Payout" value={`${money(payout)} ${cur}`} sub={roi > 0 ? `${roi.toFixed(1)}× on open` : "open positions"} mono />
      <Card glow="rgba(124,108,255,.2)" label="Tracked Levels" value={status?.trackedKeys ?? 0} sub="deduped this session" />
    </div>
  );
}

function Card({
  glow,
  label,
  value,
  sub,
  chips,
  mono,
  warn,
  valueClass,
  meter,
}: {
  glow: string;
  label: string;
  value: number | string;
  sub?: string;
  chips?: React.ReactNode;
  mono?: boolean;
  warn?: boolean;
  valueClass?: string;
  meter?: number | null;
}) {
  return (
    <div className="card kpi" style={{ ["--glow" as string]: glow }}>
      <div className="label">{label}</div>
      <div className={`value ${mono ? "mono" : ""} ${warn ? "warn" : ""} ${valueClass ?? ""}`}>{value}</div>
      {typeof meter === "number" && (
        <div className="meter">
          <div style={{ width: `${meter}%`, background: meter < 15 ? "var(--down)" : "linear-gradient(90deg,var(--accent-2),var(--cheap))" }} />
        </div>
      )}
      {chips ? <div className="delta">{chips}</div> : sub ? <div className="delta"><span>{sub}</span></div> : null}
    </div>
  );
}
