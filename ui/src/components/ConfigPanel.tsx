import type React from "react";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { RuntimeConfig } from "../types";

type Draft = RuntimeConfig & { _prefixes: string };

function toDraft(c: RuntimeConfig): Draft {
  return { ...c, _prefixes: c.marketSlugPrefixes.join(", ") };
}

export function ConfigPanel({
  config,
  onSaved,
}: {
  config: RuntimeConfig | null;
  onSaved: (c: RuntimeConfig) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(config ? toDraft(config) : null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Adopt server config only while the user hasn't started editing.
  useEffect(() => {
    if (config && !dirty) setDraft(toDraft(config));
  }, [config, dirty]);

  if (!draft) return <section className="panel">Loading config…</section>;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
    setDirty(true);
    setMsg(null);
  };

  const num =
    <K extends keyof Draft>(key: K) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      set(key, Number(e.target.value) as Draft[K]);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    const { _prefixes, ...rest } = draft;
    const patch: Partial<RuntimeConfig> = {
      ...rest,
      marketSlugPrefixes: _prefixes
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    try {
      const res = await api.updateConfig(patch);
      onSaved(res.config);
      setDraft(toDraft(res.config));
      setDirty(false);
      setMsg({ kind: "ok", text: "Saved" });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    if (config) setDraft(toDraft(config));
    setDirty(false);
    setMsg(null);
  };

  return (
    <section className="panel config">
      <div className="panel-head">
        <h2>Configuration</h2>
        {dirty && <span className="badge-dirty">unsaved</span>}
      </div>

      <div className={`mode-toggle ${draft.dryRun ? "" : "live"}`}>
        <div>
          <strong>{draft.dryRun ? "Paper trading" : "LIVE trading"}</strong>
          <p>{draft.dryRun ? "Orders are logged only, no money at risk." : "Real orders will be submitted."}</p>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={!draft.dryRun}
            onChange={(e) => set("dryRun", !e.target.checked)}
          />
          <span className="slider" />
        </label>
      </div>

      <div className="grid">
        <Field label="Poll interval (ms)">
          <input type="number" min={1000} step={500} value={draft.pollIntervalMs} onChange={num("pollIntervalMs")} />
        </Field>
        <Field label="Markets (slug prefixes)" wide>
          <input value={draft._prefixes} onChange={(e) => set("_prefixes", e.target.value)} />
        </Field>

        <fieldset className="group">
          <legend>Cheap reversal leg</legend>
          <Field label="Buy min">
            <input type="number" step={0.01} value={draft.cheapBuyMin} onChange={num("cheapBuyMin")} />
          </Field>
          <Field label="Buy max">
            <input type="number" step={0.01} value={draft.cheapBuyMax} onChange={num("cheapBuyMax")} />
          </Field>
          <Field label="USDC / order">
            <input type="number" step={1} value={draft.cheapOrderUsdc} onChange={num("cheapOrderUsdc")} />
          </Field>
        </fieldset>

        <fieldset className="group">
          <legend>
            Hedge leg
            <label className="inline-switch">
              <input
                type="checkbox"
                checked={draft.enableExpensiveHedge}
                onChange={(e) => set("enableExpensiveHedge", e.target.checked)}
              />
              {draft.enableExpensiveHedge ? "on" : "off"}
            </label>
          </legend>
          <Field label="Buy min">
            <input type="number" step={0.01} disabled={!draft.enableExpensiveHedge} value={draft.expensiveBuyMin} onChange={num("expensiveBuyMin")} />
          </Field>
          <Field label="Buy max">
            <input type="number" step={0.01} disabled={!draft.enableExpensiveHedge} value={draft.expensiveBuyMax} onChange={num("expensiveBuyMax")} />
          </Field>
          <Field label="USDC / order">
            <input type="number" step={1} disabled={!draft.enableExpensiveHedge} value={draft.expensiveOrderUsdc} onChange={num("expensiveOrderUsdc")} />
          </Field>
          <Field label="Min favorite ask" hint="Skip hedge unless favorite ask ≥ this (avoids buying coin-flips)">
            <input type="number" step={0.01} disabled={!draft.enableExpensiveHedge} value={draft.hedgeMinFavoriteAsk} onChange={num("hedgeMinFavoriteAsk")} />
          </Field>
        </fieldset>

        <fieldset className="group">
          <legend>Limits & window</legend>
          <Field label="Max shares / order">
            <input type="number" step={1} value={draft.maxSharesPerOrder} onChange={num("maxSharesPerOrder")} />
          </Field>
          <Field label="Max daily spend (USDC)" hint="0 = no cap">
            <input type="number" step={10} value={draft.maxDailySpendUsdc} onChange={num("maxDailySpendUsdc")} />
          </Field>
          <Field label="Min minutes left">
            <input type="number" step={1} value={draft.minutesBeforeCloseMin} onChange={num("minutesBeforeCloseMin")} />
          </Field>
          <Field label="Max minutes left">
            <input type="number" step={1} value={draft.minutesBeforeCloseMax} onChange={num("minutesBeforeCloseMax")} />
          </Field>
        </fieldset>
      </div>

      <div className="config-actions">
        <button className="btn btn-save" disabled={!dirty || saving} onClick={save}>
          {saving ? "Saving…" : "Save changes"}
        </button>
        <button className="btn btn-ghost" disabled={!dirty || saving} onClick={reset}>
          Reset
        </button>
        {msg && <span className={msg.kind === "ok" ? "ok" : "warn"}>{msg.text}</span>}
      </div>
    </section>
  );
}

function Field({
  label,
  hint,
  wide,
  children,
}: {
  label: string;
  hint?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className={`field ${wide ? "wide" : ""}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
