import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import fastifyWebsocket from "@fastify/websocket";

import type { Engine } from "./engine.js";
import type { Logger, LogEvent } from "./logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
// Built backend lives in dist/, UI build lives in ui/dist next to the project root.
const UI_DIST = join(__dirname, "..", "ui", "dist");

interface WsLike {
  send(data: string): void;
  on(event: string, cb: (...args: unknown[]) => void): void;
  readyState: number;
}

export async function startServer(
  engine: Engine,
  logger: Logger,
  port: number,
): Promise<void> {
  const app = Fastify({ logger: false });
  await app.register(fastifyWebsocket);

  // ----- REST --------------------------------------------------------------

  app.get("/api/status", async () => ({
    status: engine.status(),
    time: engine.timeStatus(),
    config: engine.getRuntime(),
  }));

  app.get("/api/config", async () => engine.getRuntime());

  app.patch("/api/config", async (request, reply) => {
    try {
      const patch = (request.body ?? {}) as Record<string, unknown>;
      const updated = engine.updateConfig(patch);
      return { ok: true, config: updated };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      reply.code(400);
      return { ok: false, error: message };
    }
  });

  app.post("/api/control", async (request, reply) => {
    const { action } = (request.body ?? {}) as { action?: string };
    switch (action) {
      case "start":
        engine.start();
        break;
      case "stop":
        engine.stop();
        break;
      case "kill":
        engine.kill();
        break;
      case "reset":
        engine.reset();
        break;
      default:
        reply.code(400);
        return { ok: false, error: `Unknown action: ${action}` };
    }
    return { ok: true, status: engine.status() };
  });

  app.get("/api/positions", async () => engine.positions_());
  app.get("/api/history", async () => engine.recentOrders());
  app.get("/api/watch", async () => engine.watch());
  app.get("/api/logs", async () => logger.history());
  app.get("/api/pnl", async () => engine.pnlSnapshot());

  // ----- WebSocket: live log stream + status heartbeat ---------------------

  app.get("/ws", { websocket: true }, (connection) => {
    // Tolerate both @fastify/websocket signatures (socket vs { socket }).
    const ws = ((connection as { socket?: WsLike }).socket ?? connection) as WsLike;

    const safeSend = (payload: unknown) => {
      try {
        if (ws.readyState === 1) ws.send(JSON.stringify(payload));
      } catch {
        /* client gone */
      }
    };

    safeSend({
      type: "snapshot",
      status: engine.status(),
      time: engine.timeStatus(),
      config: engine.getRuntime(),
      watch: engine.watch(),
      logs: logger.history(),
      pnl: engine.pnlSnapshot(),
    });

    const onLog = (entry: LogEvent) => safeSend({ type: "log", entry });
    logger.on("log", onLog);

    const heartbeat = setInterval(() => {
      safeSend({
        type: "status",
        status: engine.status(),
        time: engine.timeStatus(),
        watch: engine.watch(),
        pnl: engine.pnlSnapshot(),
      });
    }, 1000);

    ws.on("close", () => {
      clearInterval(heartbeat);
      logger.off("log", onLog);
    });
  });

  // ----- Static UI ---------------------------------------------------------

  if (existsSync(UI_DIST)) {
    await app.register(fastifyStatic, { root: UI_DIST });
    // SPA fallback for any non-API path.
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith("/api") || request.url.startsWith("/ws")) {
        reply.code(404).send({ error: "Not found" });
        return;
      }
      reply.sendFile("index.html");
    });
  } else {
    app.get("/", async () => ({
      message:
        "API is running. Build the dashboard with `npm run ui:build` (or run `npm run ui:dev` for live UI).",
    }));
  }

  // Localhost-only: the bot holds a signing key, so the control surface must
  // not be exposed beyond this machine.
  await app.listen({ port, host: "127.0.0.1" });
  logger.info("server.listening", `Dashboard ready at http://127.0.0.1:${port}`);
}
