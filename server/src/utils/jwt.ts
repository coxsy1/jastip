/**
 * JWT authentication utilities for token creation and verification.
 */

import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../config/index.js";

export interface TokenPayload {
  userId: string;
  email: string;
  role: string;
  jti?: string;
  [key: string]: unknown;
}

/**
 * Generates a short-lived access token (default 15 menit).
 */
export function generateAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessExpiresIn,
  } as jwt.SignOptions);
}

/**
 * Generates a long-lived refresh token (default 7 hari) with unique jti (nonce).
 */
export function generateRefreshToken(payload: TokenPayload): string {
  const jti = crypto.randomUUID();
  return jwt.sign({ ...payload, jti }, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshExpiresIn,
  } as jwt.SignOptions);
}

/**
 * Verifies dan decode access token. Throws jika token invalid/expired.
 */
export function verifyAccessToken<T = TokenPayload>(token: string): T {
  return jwt.verify(token, config.jwt.accessSecret) as T;
}

/**
 * Verifies dan decode refresh token. Throws jika token invalid/expired.
 */
export function verifyRefreshToken<T = TokenPayload>(token: string): T {
  return jwt.verify(token, config.jwt.refreshSecret) as T;
}
