import type React from "react";
import { useEffect, useState } from "react";
import { api } from "../api";
import { money } from "../format";
import type { RuntimeConfig } from "../types";

type Draft = RuntimeConfig & { _prefixes: string };

const toDraft = (c: RuntimeConfig): Draft => ({ ...c, _prefixes: c.marketSlugPrefixes.join(", ") });

/** Reference-style pill toggle: off (green) ⇄ on (red). */
function Switch({
  on,
  offLabel,
  onLabel,
  knobOff,
  knobOn,
  onToggle,
}: {
  on: boolean;
  offLabel: string;
  onLabel: string;
  knobOff: string;
  knobOn: string;
  onToggle: () => void;
}) {
  return (
    <div
      className={`switch ${on ? "live" : ""}`}
      role="button"
      tabIndex={0}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggle();
        }
      }}
    >
      <div className="lbl-off">{offLabel}</div>
      <div className="lbl-on">{onLabel}</div>
      <div className="knob">{on ? knobOn : knobOff}</div>
    </div>
  );
}

export function ConfigForm({ config, onSaved }: { config: RuntimeConfig | null; onSaved: (c: RuntimeConfig) => void }) {
  const [draft, setDraft] = useState<Draft | null>(config ? toDraft(config) : null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (config && !dirty) setDraft(toDraft(config));
  }, [config, dirty]);

  if (!draft) return <div className="card cfg">Loading config…</div>;

  const cur = (draft.currency || "USDC").toUpperCase();
  const pct = draft.orderSizeMode === "percent";

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
    setDirty(true);
    setMsg(null);
  };
  const num = <K extends keyof Draft>(key: K) => (e: React.ChangeEvent<HTMLInputElement>) =>
    set(key, Number(e.target.value) as Draft[K]);

  const save = async () => {
    if (!draft.dryRun && !window.confirm("Switch to LIVE mode? This will place REAL orders.")) return;
    setSaving(true);
    setMsg(null);
    const { _prefixes, ...rest } = draft;
    const patch: Partial<RuntimeConfig> = {
      ...rest,
      marketSlugPrefixes: _prefixes.split(",").map((s) => s.trim()).filter(Boolean),
    };
    try {
      const res = await api.updateConfig(patch);
      onSaved(res.config);
      setDraft(toDraft(res.config));
      setDirty(false);
      setMsg({ kind: "ok", text: "Config applied" });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  };

  const revert = () => {
    if (config) setDraft(toDraft(config));
    setDirty(false);
    setMsg(null);
  };

  return (
    <div>
      <div className="section-title">
        Control &amp; Configuration <span className="line" />
      </div>
      <div className="card cfg form">
        <div className="frow">
          <div>
            <label>Running mode</label>
            <span className="hint">live places real orders</span>
          </div>
          <Switch on={!draft.dryRun} offLabel="DRY-RUN" onLabel="LIVE" knobOff="DRY" knobOn="LIVE" onToggle={() => set("dryRun", !draft.dryRun)} />
        </div>
        <div className="frow">
          <div><label>Display unit</label><span className="hint">label only — Polymarket settles in USDC</span></div>
          <input type="text" maxLength={8} style={{ width: 90, textTransform: "uppercase" }} value={draft.currency} onChange={(e) => set("currency", e.target.value as Draft["currency"])} />
        </div>
        <div className="frow">
          <div><label>Initial money (bankroll)</label><span className="hint">{cur} cap on total deployed (0 = none)</span></div>
          <input type="number" min={0} step={10} value={draft.bankrollUsdc} onChange={num("bankrollUsdc")} />
        </div>
        <div className="frow">
          <div><label>Order sizing</label><span className="hint">fixed amount or % of bankroll</span></div>
          <Switch on={pct} offLabel="FIXED" onLabel="% BANK" knobOff="FIX" knobOn="%" onToggle={() => set("orderSizeMode", (pct ? "fixed" : "percent") as Draft["orderSizeMode"])} />
        </div>

        <div className="group-title">Cheap · reversal leg</div>
        <div className="frow"><label>Buy min (¢)</label><input type="number" step={0.01} value={draft.cheapBuyMin} onChange={num("cheapBuyMin")} /></div>
        <div className="frow"><label>Buy max (¢)</label><input type="number" step={0.01} value={draft.cheapBuyMax} onChange={num("cheapBuyMax")} /></div>
        {pct ? (
          <div className="frow">
            <div><label>Order size (% bankroll)</label><span className="hint">≈ {money((draft.bankrollUsdc * draft.cheapOrderPct) / 100)} {cur}/order</span></div>
            <input type="number" min={0} max={100} step={0.5} value={draft.cheapOrderPct} onChange={num("cheapOrderPct")} />
          </div>
        ) : (
          <div className="frow"><label>Order size ({cur})</label><input type="number" step={1} value={draft.cheapOrderUsdc} onChange={num("cheapOrderUsdc")} /></div>
        )}

        <div className="group-title">Hedge · favorite leg</div>
        <div className="frow">
          <div><label>Hedge enabled</label></div>
          <Switch on={!draft.enableExpensiveHedge} offLabel="ON" onLabel="OFF" knobOff="ON" knobOn="OFF" onToggle={() => set("enableExpensiveHedge", !draft.enableExpensiveHedge)} />
        </div>
        <div className="frow"><label>Buy min (¢)</label><input type="number" step={0.01} disabled={!draft.enableExpensiveHedge} value={draft.expensiveBuyMin} onChange={num("expensiveBuyMin")} /></div>
        <div className="frow"><label>Buy max (¢)</label><input type="number" step={0.01} disabled={!draft.enableExpensiveHedge} value={draft.expensiveBuyMax} onChange={num("expensiveBuyMax")} /></div>
        {pct ? (
          <div className="frow">
            <div><label>Order size (% bankroll)</label><span className="hint">≈ {money((draft.bankrollUsdc * draft.expensiveOrderPct) / 100)} {cur}/order</span></div>
            <input type="number" min={0} max={100} step={0.5} disabled={!draft.enableExpensiveHedge} value={draft.expensiveOrderPct} onChange={num("expensiveOrderPct")} />
          </div>
        ) : (
          <div className="frow"><label>Order size ({cur})</label><input type="number" step={1} disabled={!draft.enableExpensiveHedge} value={draft.expensiveOrderUsdc} onChange={num("expensiveOrderUsdc")} /></div>
        )}
        <div className="frow">
          <div><label>Min favorite ask</label><span className="hint">skip hedge below this (no coin-flips)</span></div>
          <input type="number" step={0.01} disabled={!draft.enableExpensiveHedge} value={draft.hedgeMinFavoriteAsk} onChange={num("hedgeMinFavoriteAsk")} />
        </div>

        <div className="group-title">Sizing &amp; timing</div>
        <div className="frow"><label>Max shares / order</label><input type="number" step={1} value={draft.maxSharesPerOrder} onChange={num("maxSharesPerOrder")} /></div>
        <div className="frow"><div><label>Max daily spend ({cur})</label><span className="hint">live only · 0 = no cap</span></div><input type="number" step={10} value={draft.maxDailySpendUsdc} onChange={num("maxDailySpendUsdc")} /></div>
        <div className="frow"><label>Poll interval (s)</label><input type="number" step={1} value={draft.pollIntervalMs / 1000} onChange={(e) => set("pollIntervalMs", Math.round(Number(e.target.value) * 1000))} /></div>
        <div className="frow"><label>Window: min left</label><input type="number" step={1} value={draft.minutesBeforeCloseMin} onChange={num("minutesBeforeCloseMin")} /></div>
        <div className="frow"><label>Window: max left</label><input type="number" step={1} value={draft.minutesBeforeCloseMax} onChange={num("minutesBeforeCloseMax")} /></div>

        <div className="group-title">Markets (comma-separated slug prefixes)</div>
        <div className="frow full"><input type="text" className="wide" value={draft._prefixes} onChange={(e) => set("_prefixes", e.target.value)} /></div>

        <div className="btn-row" style={{ marginTop: 14 }}>
          <button className="btn primary" disabled={!dirty || saving} onClick={save}>
            <span className="ic">✓</span>{saving ? "Applying…" : "Apply config"}
          </button>
          <button className="btn ghost" disabled={!dirty || saving} onClick={revert}>
            <span className="ic">↺</span>Revert
          </button>
          {msg && <span className={msg.kind === "ok" ? "ok" : "warn"} style={{ alignSelf: "center", fontSize: 12 }}>{msg.text}</span>}
        </div>
        {!draft.dryRun && (
          <div className="formnote warn">⚠ LIVE mode places real orders. Requires PRIVATE_KEY &amp; FUNDER_ADDRESS in .env.</div>
        )}
      </div>
    </div>
  );
}
