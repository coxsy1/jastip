import { Hono } from "hono";
import { authRoutes } from "./auth.routes.js";
import { userRoutes } from "./user.routes.js";
import { customerRoutes } from "./customer.routes.js";
import { storeRoutes } from "./store.routes.js";
import { batchRoutes } from "./batch.routes.js";
import { orderRoutes } from "./order.routes.js";
import { orderItemRoutes } from "./order-item.routes.js";
import { clientRoutes } from "./client.routes.js";
import { JsonResponse } from "../utils/response.js";
import { db } from "../db/client.js";

const apiRouter = new Hono();

// ============================================================================
// 1. SYSTEM & HEALTH CHECK
// ============================================================================
apiRouter.get("/health", async (c) => {
    const ishealthy = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);
    const data = {
        status: ishealthy ? "ok" : "degraded",
        database: ishealthy ? "connected" : "disconnected",
        timestamp: new Date().toISOString(),
    };
    return ishealthy 
    ? JsonResponse.success(c, data) 
    : c.json(
                {
                    success: false,
                    message: "Layanan terdegradasi: koneksi database bermasalah",
                    data,
                },
                503
            );
}); 
// ============================================================================
// 2. ADMIN PANEL / BACK OFFICE ROUTES (INTERNAL OPERATIONS)
// Memerlukan autentikasi JWT + penegakan RBAC (Owner, Admin)
// ============================================================================
apiRouter.route("/auth", authRoutes);
apiRouter.route("/users", userRoutes);
apiRouter.route("/customers", customerRoutes);
apiRouter.route("/stores", storeRoutes);
apiRouter.route("/batches", batchRoutes);
apiRouter.route("/orders", orderRoutes);
apiRouter.route("/order-items", orderItemRoutes);

// ============================================================================
// 3. WEB CLIENT / CUSTOMER PORTAL ROUTES (PUBLIC / CLIENT-FACING)
// Layanan publik mandiri untuk pelanggan (katalog promo, tracking order, invoice)
// ============================================================================
apiRouter.route("/client", clientRoutes);

export { apiRouter };

