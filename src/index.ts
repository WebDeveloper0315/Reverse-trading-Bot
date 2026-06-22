import { loadConfig, toRuntimeConfig, validateTradingConfig } from "./config.js";
import { Engine } from "./engine.js";
import { Logger } from "./logger.js";
import { startServer } from "./server.js";

async function main(): Promise<void> {
  const config = loadConfig();
  validateTradingConfig(config);

  // Console shows important status only (started/stopped/live order/error/kill);
  // the full event stream goes to the dashboard over WebSocket.
  const logger = new Logger("info");
  const runtime = toRuntimeConfig(config);
  const engine = Engine.create(config, runtime, logger);

  await startServer(engine, logger, config.serverPort);

  // Bot does not auto-trade on boot — you arm it from the dashboard. This keeps
  // a live key from posting orders the moment the process starts.
  logger.info("boot", "Engine idle — open the dashboard and press Start", {
    dryRun: runtime.dryRun,
    port: config.serverPort,
  });

  const shutdown = (signal: string) => {
    logger.info("engine.stopped", `Received ${signal} — shutting down`);
    engine.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch((error) => {
  console.error("[fatal]", error);
  process.exit(1);
});
