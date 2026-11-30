import { USER_ROLES, type UserRole } from "../constants/index.js";

/**
 * Field yang disembunyikan dari non-Owner (Admin).
 * PRD v2 §8: "respons Admin tidak memuat actualCostForeign, actualRateIdr, biaya batch, atau profit"
 */
const RESTRICTED_NON_OWNER_KEYS = new Set([
  "actualCostForeign",
  "actualRateIdr",
  "profit",
  "profitEst",
  "costs",        // batch_costs array
  "batchCosts",   // alias
]);

/**
 * Recursively filters sensitive fields based on the authenticated user's role.
 * PRD v2: hanya 2 role (Owner, Admin). Admin = non-Owner: strip modal/profit fields.
 */
export function sanitizeForRole<T = unknown>(role: UserRole | string | undefined, data: T): T {
  if (!data || typeof data !== "object") {
    return data;
  }

  // Owner has full visibility
  if (role === USER_ROLES.OWNER) {
    return data;
  }

  if (Array.isArray(data)) {
    return data.map((item) => sanitizeForRole(role, item)) as unknown as T;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (RESTRICTED_NON_OWNER_KEYS.has(key)) {
      continue;
    }

    if (value && typeof value === "object") {
      sanitized[key] = sanitizeForRole(role, value);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized as T;
}
