/**
 * Global application constants and variables.
 * Centralized place for shared values across routes, controllers, services, repositories, and utils.
 * Sinkron dengan PRD v2 (multi-website, Store & Batch).
 */

export const USER_ROLES = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const CUSTOMER_TAGS = {
  REGULAR: "REGULAR",
  VIP: "VIP",
  WARNING: "WARNING",
} as const;

export type CustomerTag = (typeof CUSTOMER_TAGS)[keyof typeof CUSTOMER_TAGS];

export const FEE_TYPES = {
  FIXED: "FIXED",
  PERCENT: "PERCENT",
} as const;

export type FeeType = (typeof FEE_TYPES)[keyof typeof FEE_TYPES];

export const ALLOCATE_BY = {
  WEIGHT: "WEIGHT",
  VALUE: "VALUE",
  EQUAL: "EQUAL",
} as const;

export type AllocateByType = (typeof ALLOCATE_BY)[keyof typeof ALLOCATE_BY];

export const BATCH_STATUSES = {
  OPEN: "OPEN",
  CLOSED: "CLOSED",
  ORDERED: "ORDERED",
  ARRIVED: "ARRIVED",
  DONE: "DONE",
  CANCELLED: "CANCELLED",
} as const;

export type BatchStatus = (typeof BATCH_STATUSES)[keyof typeof BATCH_STATUSES];

/** Peta transisi status batch yang diizinkan (maju). Mundur hanya Owner + alasan. */
export const BATCH_STATUS_TRANSITIONS: Record<string, string[]> = {
  OPEN: ["CLOSED", "CANCELLED"],
  CLOSED: ["ORDERED", "CANCELLED"],
  ORDERED: ["ARRIVED", "CANCELLED"],
  ARRIVED: ["DONE", "CANCELLED"],
  DONE: [],
  CANCELLED: [],
};

export const BATCH_COST_TYPES = {
  INTL_SHIPPING: "INTL_SHIPPING",
  FORWARDER: "FORWARDER",
  CUSTOMS: "CUSTOMS",
  OTHER: "OTHER",
} as const;

export type BatchCostType = (typeof BATCH_COST_TYPES)[keyof typeof BATCH_COST_TYPES];

export const ORDER_STATUSES = {
  OPEN: "OPEN",
  PURCHASED: "PURCHASED",
  ARRIVED: "ARRIVED",
  SHIPPED: "SHIPPED",
  DONE: "DONE",
  CANCELLED: "CANCELLED",
} as const;

export type OrderStatus = (typeof ORDER_STATUSES)[keyof typeof ORDER_STATUSES];

export const ORDER_STATUS_TRANSITIONS: Record<string, string[]> = {
  OPEN: ["PURCHASED", "CANCELLED"],
  PURCHASED: ["ARRIVED", "CANCELLED"],
  ARRIVED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DONE"],
  DONE: [],
  CANCELLED: [],
};

export const ITEM_STATUSES = {
  PENDING: "PENDING",
  ORDERED: "ORDERED",
  ARRIVED: "ARRIVED",
  CANCELLED: "CANCELLED",
} as const;

export type ItemStatus = (typeof ITEM_STATUSES)[keyof typeof ITEM_STATUSES];

export const ITEM_STATUS_TRANSITIONS: Record<string, string[]> = {
  PENDING: ["ORDERED", "CANCELLED"],
  ORDERED: ["ARRIVED", "CANCELLED"],
  ARRIVED: [],
  CANCELLED: [],
};

export const PAYMENT_STATUSES = {
  UNPAID: "UNPAID",
  PARTIAL: "PARTIAL",
  PAID: "PAID",
  OVERPAID: "OVERPAID",
} as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[keyof typeof PAYMENT_STATUSES];

export const ORDER_FEE_TYPES = {
  INTL_SHIPPING: "INTL_SHIPPING",
  FORWARDER: "FORWARDER",
  CUSTOMS: "CUSTOMS",
  LOCAL_SHIPPING: "LOCAL_SHIPPING",
  OTHER: "OTHER",
} as const;

export type OrderFeeType = (typeof ORDER_FEE_TYPES)[keyof typeof ORDER_FEE_TYPES];

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

export const ERROR_CODES = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  DUPLICATE_PHONE: "DUPLICATE_PHONE",
  TOKEN_EXPIRED: "TOKEN_EXPIRED",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  USER_INACTIVE: "USER_INACTIVE",
  PASSWORD_CHANGE_REQUIRED: "PASSWORD_CHANGE_REQUIRED",
  LAST_OWNER_PROTECTED: "LAST_OWNER_PROTECTED",
  RATE_LIMITED: "RATE_LIMITED",
  BATCH_CLOSED: "BATCH_CLOSED",
  INVALID_STATE_TRANSITION: "INVALID_STATE_TRANSITION",
  PAYMENT_ALREADY_VOID: "PAYMENT_ALREADY_VOID",
  RECAP_LOCKED: "RECAP_LOCKED",
  ALLOCATION_MISMATCH: "ALLOCATION_MISMATCH",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  INTERNAL_SERVER_ERROR: "INTERNAL_SERVER_ERROR",
  MISSING_API_KEY: "MISSING_API_KEY",
  INVALID_API_KEY: "INVALID_API_KEY",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const AUTH_CONSTANTS = {
  API_KEY_HEADER: "x-api-key",
  AUTH_HEADER: "Authorization",
  BEARER_PREFIX: "Bearer ",
  REFRESH_TOKEN_COOKIE: "refreshToken",
} as const;

export const PAGINATION_DEFAULTS = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
} as const;

export const APP_TIMEZONE = "Asia/Jakarta" as const;
