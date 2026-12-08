import type { Context } from "hono";
import type { UserRole } from "../constants/index.js";
import type { AppLogger } from "../utils/logger.js";

export interface ClientMeta {
  ip: string;
  userAgent: string | null;
}

export interface Variables {
  requestId: string;
  logger: AppLogger;
  userId: string;
  email: string;
  role: UserRole;
  mustChangePassword: boolean;
  clientMeta: ClientMeta;
}

export interface AppEnv {
  Variables: Variables;
}

export type AppContext = Context<AppEnv>;

export type ValidatedJsonContext<T> = Context<AppEnv, string, { out: { json: T } }>;
