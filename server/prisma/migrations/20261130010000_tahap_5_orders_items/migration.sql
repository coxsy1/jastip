-- Tahap 5: Order, OrderItem, OrderFee
CREATE TYPE "OrderStatus" AS ENUM ('OPEN', 'PURCHASED', 'ARRIVED', 'SHIPPED', 'DONE', 'CANCELLED');
CREATE TYPE "ItemStatus" AS ENUM ('PENDING', 'ORDERED', 'ARRIVED', 'CANCELLED');
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID', 'OVERPAID');
CREATE TYPE "OrderFeeType" AS ENUM ('INTL_SHIPPING', 'FORWARDER', 'CUSTOMS', 'LOCAL_SHIPPING', 'OTHER');

CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "invoice_code" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "created_by_id" TEXT,
    "ship_name" TEXT NOT NULL,
    "ship_phone" TEXT NOT NULL,
    "ship_address" TEXT,
    "status" "OrderStatus" NOT NULL DEFAULT 'OPEN',
    "discount" INTEGER NOT NULL DEFAULT 0,
    "items_total" INTEGER NOT NULL DEFAULT 0,
    "fees_total" INTEGER NOT NULL DEFAULT 0,
    "total_amount" INTEGER NOT NULL DEFAULT 0,
    "paid_amount" INTEGER NOT NULL DEFAULT 0,
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "courier" TEXT,
    "tracking_number" TEXT,
    "local_shipping_cost" INTEGER NOT NULL DEFAULT 0,
    "invoice_issued_at" TIMESTAMP(3),
    "cancel_reason" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "order_items" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT,
    "qty" INTEGER NOT NULL,
    "price_foreign" DECIMAL(18,4) NOT NULL,
    "rate_snapshot" DECIMAL(18,4) NOT NULL,
    "unit_price_idr" INTEGER NOT NULL,
    "fee_idr" INTEGER NOT NULL,
    "weight_g" INTEGER,
    "status" "ItemStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "order_fees" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "type" "OrderFeeType" NOT NULL,
    "amount_idr" INTEGER NOT NULL,
    "is_billed" BOOLEAN NOT NULL DEFAULT true,
    "is_manual" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_fees_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "orders_invoice_code_key" ON "orders"("invoice_code");
CREATE INDEX "orders_batch_id_status_idx" ON "orders"("batch_id", "status");
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");
CREATE INDEX "orders_deleted_at_idx" ON "orders"("deleted_at");
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");
CREATE INDEX "order_fees_order_id_idx" ON "order_fees"("order_id");

ALTER TABLE "orders" ADD CONSTRAINT "orders_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_fees" ADD CONSTRAINT "order_fees_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
