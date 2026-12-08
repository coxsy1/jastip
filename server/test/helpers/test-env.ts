/**
 * Deterministic test environment variables loaded before config/dotenv.
 */
process.env.NODE_ENV = "test";
process.env.API_KEY = "jastipops-secure-api-key-2026";
process.env.DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://user:password@localhost:5432/jastipops?schema=public";
process.env.JWT_ACCESS_SECRET = "test-jwt-access-secret-minimum-32-chars";
process.env.JWT_REFRESH_SECRET = "test-jwt-refresh-secret-minimum-32-chars";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.JWT_REFRESH_EXPIRES_IN = "7d";
process.env.BCRYPT_SALT_ROUNDS = "10";
process.env.CORS_ORIGIN = "http://localhost:5173";
process.env.LOG_LEVEL = "silent";
process.env.TRUST_PROXY = "true";
