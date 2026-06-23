import { useEffect, useRef, useState } from "react";
import { useBot, api } from "./api";
import type { PlacedOrderRecord } from "./types";
import { TopBar } from "./components/TopBar";
import { Kpis } from "./components/Kpis";
import { PnlPanel } from "./components/PnlPanel";
import { Markets } from "./components/Markets";
import { OrdersTable } from "./components/OrdersTable";
import { ActivityLog } from "./components/ActivityLog";
import { ConfigForm } from "./components/ConfigForm";
import { Positions } from "./components/Positions";

export function App() {
  const bot = useBot();
  const [orders, setOrders] = useState<PlacedOrderRecord[]>([]);
  const currency = bot.config?.currency ?? "USDC";

  // Anchor the server clock so countdowns stay correct despite local drift,
  // then advance it locally on a 1s tick (independent of WebSocket pushes).
  const anchor = useRef<{ serverTrue: number; clientAt: number } | null>(null);
  const [, force] = useState(0);
  if (bot.status) anchor.current = { serverTrue: bot.status.serverTime, clientAt: Date.now() };
  useEffect(() => {
    const id = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const serverNow = anchor.current
    ? anchor.current.serverTrue + (Date.now() - anchor.current.clientAt)
    : Date.now();

  // Re-fetch order history whenever the placed/failed counters change.
  const sig = `${bot.status?.ordersPlaced ?? 0}:${bot.status?.ordersFailed ?? 0}`;
  useEffect(() => {
    let alive = true;
    api.history().then((r) => alive && setOrders(r)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [sig]);

  return (
    <div className="wrap">
      <TopBar status={bot.status} time={bot.time} connected={bot.connected} serverNow={serverNow} />

      {bot.status && !bot.status.dryRun && (
        <div className="live-banner">
          ⚠ LIVE trading is enabled — real orders will be submitted from your account.
        </div>
      )}

      <Kpis status={bot.status} currency={currency} bankroll={bot.config?.bankrollUsdc ?? 0} />

      <div className="columns">
        <div className="stack">
          <PnlPanel data={bot.pnl} currency={currency} />
          <Markets watch={bot.watch} serverNow={serverNow} />
          <OrdersTable orders={orders} />
        </div>
        <div className="stack">
          <ConfigForm config={bot.config} onSaved={bot.setConfig} />
          <Positions signature={sig} />
          <ActivityLog logs={bot.logs} />
        </div>
      </div>

      <footer>
        Reverse Bot dashboard · live via WebSocket ·{" "}
        <a href="https://polymarket.com/@odahoa?tab=activity" target="_blank" rel="noopener">
          @odahoa activity ↗
        </a>
      </footer>
    </div>
  );
}
