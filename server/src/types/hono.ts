import type { UserRole } from "../constants/index.js";
import type { AppLogger } from "../utils/logger.js";

export interface AppVariables {
  requestId: string;
  logger: AppLogger;
  userId: string;
  email: string;
  role: UserRole;
  mustChangePassword: boolean;
}

export interface AppEnv {
  Variables: AppVariables;
}
