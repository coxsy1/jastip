-- PRD v2 sync (Tahap 0 - Tahap 3):
-- 1. Role enum hanya OWNER dan ADMIN (migrasi data lama SHOPPER/WAREHOUSE -> ADMIN)
-- 2. Hapus kolom legacy users.refresh_token
-- 3. Tambah customers.must_pay_full
-- 4. Buat tabel stores, batches, batch_costs

-- Update existing non-OWNER/ADMIN users safely before narrowing Role enum
UPDATE "users" SET "role" = 'ADMIN' WHERE "role"::text IN ('SHOPPER', 'WAREHOUSE');

-- Recreate Role enum without SHOPPER/WAREHOUSE
CREATE TYPE "Role_new" AS ENUM ('OWNER', 'ADMIN');
ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "users" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'ADMIN';
DROP TYPE "Role";
ALTER TYPE "Role_new" RENAME TO "Role";

-- Drop legacy refresh_token column on users
ALTER TABLE "users" DROP COLUMN IF EXISTS "refresh_token";

-- Add must_pay_full to customers
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "must_pay_full" BOOLEAN NOT NULL DEFAULT false;

-- CreateEnums for Store & Batch (Tahap 3)
CREATE TYPE "FeeType" AS ENUM ('FIXED', 'PERCENT');
CREATE TYPE "AllocateBy" AS ENUM ('WEIGHT', 'VALUE', 'EQUAL');
CREATE TYPE "BatchStatus" AS ENUM ('OPEN', 'CLOSED', 'ORDERED', 'ARRIVED', 'DONE', 'CANCELLED');
CREATE TYPE "BatchCostType" AS ENUM ('INTL_SHIPPING', 'FORWARDER', 'CUSTOMS', 'OTHER');

-- CreateTable stores
CREATE TABLE "stores" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "base_url" TEXT,
    "currency_code" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stores_pkey" PRIMARY KEY ("id")
);

-- CreateTable batches
CREATE TABLE "batches" (
    "id" TEXT NOT NULL,
    "store_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "visa_rate" DECIMAL(18,4) NOT NULL,
    "visa_rate_date" TIMESTAMP(3),
    "rate_idr" DECIMAL(18,4) NOT NULL,
    "fee_type" "FeeType" NOT NULL,
    "fee_value" DECIMAL(18,4) NOT NULL,
    "rounding_idr" INTEGER NOT NULL DEFAULT 100,
    "min_paid_percent" INTEGER NOT NULL DEFAULT 50,
    "allocate_by" "AllocateBy" NOT NULL DEFAULT 'WEIGHT',
    "cutoff_at" TIMESTAMP(3),
    "store_ends_at" TIMESTAMP(3),
    "status" "BatchStatus" NOT NULL DEFAULT 'OPEN',
    "store_order_no" TEXT,
    "actual_cost_foreign" DECIMAL(18,4),
    "actual_rate_idr" DECIMAL(18,4),
    "invoice_seq" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable batch_costs
CREATE TABLE "batch_costs" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "type" "BatchCostType" NOT NULL,
    "amount_idr" INTEGER NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batch_costs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stores_code_key" ON "stores"("code");
CREATE UNIQUE INDEX "batches_code_key" ON "batches"("code");
CREATE INDEX "batches_store_id_idx" ON "batches"("store_id");
CREATE INDEX "batches_status_idx" ON "batches"("status");
CREATE INDEX "batch_costs_batch_id_idx" ON "batch_costs"("batch_id");

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "batch_costs" ADD CONSTRAINT "batch_costs_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
