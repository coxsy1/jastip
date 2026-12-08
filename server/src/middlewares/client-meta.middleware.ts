import type { Next } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";
import { config } from "../config/index.js";
import type { AppContext, ClientMeta } from "../types/context.js";

/**
 * Extracts client IP safely respecting TRUST_PROXY config and falling back to socket info.
 */
function resolveClientIp(c: AppContext): string {
  if (config.security.trustProxy) {
    const forwardedFor = c.req.header("x-forwarded-for");
    if (forwardedFor) {
      const firstIp = forwardedFor.split(",")[0]?.trim();
      if (firstIp) return firstIp;
    }

    const realIp = c.req.header("x-real-ip")?.trim();
    if (realIp) return realIp;
  }

  try {
    const connInfo = getConnInfo(c);
    if (connInfo.remote.address) {
      return connInfo.remote.address;
    }
  } catch {
    // Fallback when running under app.request() in tests without a Node socket
  }

  return "127.0.0.1";
}

/**
 * Middleware that resolves client metadata (IP & User-Agent) and attaches it to context.
 */
export async function clientMetaMiddleware(c: AppContext, next: Next): Promise<void> {
  const meta: ClientMeta = {
    ip: resolveClientIp(c),
    userAgent: c.req.header("user-agent") || null,
  };
  c.set("clientMeta", meta);
  await next();
}
