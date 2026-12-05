import { serve } from "@hono/node-server";
import { app } from "./app.js";
import { config } from "./config/index.js";
import { logger } from "./utils/logger.js";

const port = config.app.port;

logger.info({ port, env: config.app.env }, `Starting ${config.app.name}`);

serve(
  {
    fetch: app.fetch,
    port,
  },
  (info) => {
    logger.info(
      { port: info.port, apiPrefix: config.app.apiPrefix },
      `Server is running on http://localhost:${info.port}${config.app.apiPrefix}`
    );
  }
);
