import { useBot } from "./api";
import { StatusHeader } from "./components/StatusHeader";
import { Controls } from "./components/Controls";
import { ConfigPanel } from "./components/ConfigPanel";
import { MarketWatch } from "./components/MarketWatch";
import { Positions } from "./components/Positions";
import { OrderHistory } from "./components/OrderHistory";
import { LogFeed } from "./components/LogFeed";

export function App() {
  const bot = useBot();

  return (
    <div className="app">
      <StatusHeader status={bot.status} time={bot.time} connected={bot.connected} />

      {!bot.status?.dryRun && bot.status && (
        <div className="live-banner">
          ⚠ LIVE trading is enabled — real orders will be submitted from your account.
        </div>
      )}

      <Controls status={bot.status} />

      <main className="layout">
        <div className="col col-left">
          <ConfigPanel config={bot.config} onSaved={bot.setConfig} />
          <MarketWatch watch={bot.watch} />
        </div>
        <div className="col col-right">
          <LogFeed logs={bot.logs} />
          <Positions />
          <OrderHistory status={bot.status} />
        </div>
      </main>
    </div>
  );
}
