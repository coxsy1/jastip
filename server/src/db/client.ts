import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { config } from "../config/index.js";

const adapter = new PrismaPg({ connectionString: config.database.url });

/**
 * Global Prisma Client singleton instance configured with PostgreSQL driver adapter.
 */
export const db = new PrismaClient({ adapter });
