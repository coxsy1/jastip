import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { z } from "zod";

const durationRegex = /^\d+(s|m|h|d)$/;

const optionalBoolean = z
  .union([z.boolean(), z.string()])
  .transform((val) => {
    if (typeof val === "boolean") return val;
    return val.toLowerCase().trim() === "true";
  })
  .default(false);

const optionalNonEmptyString = z
  .string()
  .optional()
  .transform((val) => {
    const trimmed = val?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  });

/**
 * Zod validation schema for application configuration.
 * Ensures all required environment and YAML settings are present and typed correctly (fail-fast).
 */
const configSchema = z
  .object({
    app: z.object({
      name: z.string().default("JastipOps Server"),
      env: z.enum(["development", "production", "test"]).default("development"),
      port: z.coerce.number().int().min(1).max(65535).default(3000),
      apiPrefix: z.string().default("/api/v1"),
    }),
    security: z.object({
      apiKey: z.string().min(1, "API Key is required"),
      trustProxy: optionalBoolean,
    }),
    database: z.object({
      url: z.string().min(1, "Database URL is required"),
      poolMax: z.coerce.number().int().min(1).max(100).default(10),
      poolIdleTimeoutMs: z.coerce.number().int().min(1000).default(30000),
      poolConnectionTimeoutMs: z.coerce.number().int().min(500).default(5000),
      queryTimeoutMs: z.coerce.number().int().min(500).default(10000),
    }),
    redis: z.object({
      url: optionalNonEmptyString,
    }),
    observability: z.object({
      sentryDsn: optionalNonEmptyString,
      logLevel: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    }),
    jwt: z.object({
      accessSecret: z.string().min(16, "JWT access secret must be at least 16 characters"),
      refreshSecret: z.string().min(16, "JWT refresh secret must be at least 16 characters"),
      accessExpiresIn: z
        .string()
        .regex(durationRegex, "JWT_ACCESS_EXPIRES_IN must match e.g. 15m, 1h")
        .default("15m"),
      refreshExpiresIn: z
        .string()
        .regex(durationRegex, "JWT_REFRESH_EXPIRES_IN must match e.g. 7d, 24h")
        .default("7d"),
      refreshTokenTTLdays: z.coerce.number().int().min(1).default(7),
      bcryptSaltRounds: z.coerce.number().int().min(10).max(15).default(12),
    }),
    cors: z.object({
      origin: z.string().min(1, "CORS_ORIGIN is required").default("http://localhost:5173"),
    }),
  })
  .superRefine((data, ctx) => {
    if (data.app.env === "production") {
      if (data.cors.origin.trim() === "*") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "CORS_ORIGIN cannot be '*' in production when credentials: true is enabled",
          path: ["cors", "origin"],
        });
      }
      if (!data.redis.url) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "REDIS_URL is required in production for stateless rate limiting and caching",
          path: ["redis", "url"],
        });
      }
      if (data.jwt.accessSecret.length < 32 || data.jwt.refreshSecret.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "JWT secrets must be at least 32 characters in production",
          path: ["jwt", "accessSecret"],
        });
      }
    }
  });

export type Config = z.infer<typeof configSchema>;

/**
 * Replace ${VAR:-default} or ${VAR} with environment variable values
 */
function interpolateEnv(content: string): string {
  return content.replace(/\$\{([A-Z0-9_]+)(?::-([^}]*))?\}/gi, (_, varName, defaultValue) => {
    const val = process.env[varName];
    if (val !== undefined && val !== "") {
      return val;
    }
    return defaultValue !== undefined ? defaultValue : "";
  });
}

/**
 * Loads and validates configuration from config.yaml and .env (fail-fast)
 */
function loadConfig(): Config {
  const configPath = path.resolve(process.cwd(), "config.yaml");

  if (!fs.existsSync(configPath)) {
    throw new Error(`Configuration file not found at: ${configPath}`);
  }

  const fileContent = fs.readFileSync(configPath, "utf-8");
  const interpolatedContent = interpolateEnv(fileContent);
  const rawParsed = YAML.parse(interpolatedContent);

  const parsed = configSchema.safeParse(rawParsed);

  if (!parsed.success) {
    process.stderr.write(
      JSON.stringify({
        level: "fatal",
        timestamp: new Date().toISOString(),
        service: "JastipOps Server",
        message: "Invalid configuration found in config.yaml / .env",
        errors: z.prettifyError(parsed.error),
      }) + "\n"
    );
    throw new Error("Configuration validation failed");
  }

  return parsed.data;
}

export const config = loadConfig();
