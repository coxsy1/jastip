# JastipOps Backend — Developer Documentation

> Versi dokumen: **2.1** · Terakhir diperbarui: **2026-11-30**
> Stack: **Node.js 22 · Hono 4 · TypeScript · Prisma 7 · PostgreSQL**

---

## Daftar Isi

1. [Arsitektur & Struktur Folder](#1-arsitektur--struktur-folder)
2. [Konfigurasi & Environment](#2-konfigurasi--environment)
3. [Database & Prisma](#3-database--prisma)
4. [Konstanta & Tipe Global](#4-konstanta--tipe-global)
5. [Utilities](#5-utilities)
6. [Middlewares](#6-middlewares)
7. [Validators](#7-validators)
8. [Repository Layer](#8-repository-layer)
9. [Service Layer](#9-service-layer)
10. [Controller Layer](#10-controller-layer)
11. [Routes & Endpoint Catalog](#11-routes--endpoint-catalog)
12. [Sample Request API (Semua Route)](#12-sample-request-api-semua-route)
13. [Respons API — Format Standar](#13-respons-api--format-standar)
14. [Alur Autentikasi & Keamanan](#14-alur-autentikasi--keamanan)
15. [Pengujian Otomatis (Automated Testing)](#15-pengujian-otomatis-automated-testing)

---

## 1. Arsitektur & Struktur Folder

```
jastip/
├── server/                        ← Backend (Node.js + Hono)
│   ├── prisma/
│   │   ├── schema.prisma          ← Model DB (User, RefreshToken, AuditLog, Customer, Store, Batch, BatchCost, Order, OrderItem, OrderFee)
│   │   ├── seed.ts                ← Seed data awal (Owner, Admin, Store IHERB)
│   │   └── migrations/            ← File SQL migrasi
│   ├── src/
│   │   ├── app.ts                 ← Hono app instance + secureHeaders + CORS + error handler
│   │   ├── index.ts               ← Entry point (node-server)
│   │   ├── config/
│   │   │   └── index.ts           ← Config loader (YAML + .env + Zod fail-fast)
│   │   ├── constants/
│   │   │   └── index.ts           ← USER_ROLES, CUSTOMER_TAGS, FEE_TYPES, ALLOCATE_BY, BATCH/ORDER/ITEM/PAYMENT statuses, ERROR_CODES
│   │   ├── controllers/
│   │   │   ├── auth.controller.ts     ← Handler HTTP Auth
│   │   │   ├── user.controller.ts     ← Handler HTTP User Management
│   │   │   ├── customer.controller.ts ← Handler HTTP Customer CRM
│   │   │   ├── store.controller.ts    ← Handler HTTP Store CRUD
│   │   │   ├── batch.controller.ts    ← Handler HTTP Batch CRUD + status + rate
│   │   │   └── order.controller.ts    ← Handler HTTP Order & OrderItem (Tahap 5)
│   │   ├── db/
│   │   │   └── client.ts          ← Singleton Prisma client (@prisma/adapter-pg)
│   │   ├── domain/                ← Fungsi hitung murni tanpa DB (Tahap 4)
│   │   │   ├── pricing.ts         ← unitPriceIdr, unitFee, lineTotal
│   │   │   ├── orderTotals.ts     ← subtotal, total, sisa, derivePaymentStatus
│   │   │   ├── allocation.ts      ← bagi biaya metode sisa terbesar (WEIGHT/VALUE/EQUAL)
│   │   │   ├── profit.ts          ← profit batch & rincian fee/kurs/biaya
│   │   │   ├── stateMachine.ts    ← transisi Batch/Order/Item + deriveOrderStatusFromItems
│   │   │   └── invoice.ts         ← formatInvoiceCode (JO-{KODEBATCH}-{URUT4})
│   │   ├── middlewares/
│   │   │   ├── api-key.middleware.ts  ← Validasi x-api-key timingSafeEqual
│   │   │   ├── auth.middleware.ts     ← authenticate (JWT) & authorize (RBAC: OWNER, ADMIN)
│   │   │   └── index.ts
│   │   ├── repositories/
│   │   │   ├── user.repository.ts          ← Data access User
│   │   │   ├── refresh-token.repository.ts ← Data access Multi-device Refresh Tokens
│   │   │   ├── customer.repository.ts      ← Data access Customer (Soft Delete)
│   │   │   ├── store.repository.ts         ← Data access Store
│   │   │   ├── batch.repository.ts         ← Data access Batch + BatchCost + atomic invoiceSeq
│   │   │   └── order.repository.ts         ← Data access Order, OrderItem, OrderFee (transaksi)
│   │   ├── routes/
│   │   │   ├── index.ts           ← /health probe + modular router mount
│   │   │   ├── auth.routes.ts     ← Route autentikasi (/auth)
│   │   │   ├── user.routes.ts     ← Route user management (/users)
│   │   │   ├── customer.routes.ts ← Route customer CRM (/customers)
│   │   │   ├── store.routes.ts    ← Route store management (/stores)
│   │   │   ├── batch.routes.ts    ← Route batch management (/batches)
│   │   │   ├── order.routes.ts    ← Route order (/orders)
│   │   │   ├── order-item.routes.ts ← Route order item (/order-items)
│   │   │   └── client.routes.ts   ← Stub portal pelanggan (belum masuk PRD v2)
│   │   ├── services/
│   │   │   ├── auth.service.ts     ← Business logic autentikasi & token rotation
│   │   │   ├── user.service.ts     ← Business logic user CRUD & LAST_OWNER_PROTECTED
│   │   │   ├── customer.service.ts ← Business logic customer CRM & agregasi order
│   │   │   ├── store.service.ts    ← Business logic store CRUD
│   │   │   ├── batch.service.ts    ← Business logic batch CRUD, status transition, rate change
│   │   │   └── order.service.ts    ← Business logic order, item, cut-off, summary WA
│   │   ├── utils/
│   │   │   ├── error.ts           ← AppError class & factories
│   │   │   ├── jwt.ts             ← Generate & verify JWT (dengan jti unique nonce)
│   │   │   ├── money.ts           ← Pembulatan Rp 100 & aritmetika presisi BigInt
│   │   │   ├── password.ts        ← Hash, compare, anti-timing dummy, password policy
│   │   │   ├── phone.ts           ← Normalisasi WA ke format 628...
│   │   │   ├── rate-limiter.ts    ← InMemoryRateLimiter sliding window
│   │   │   ├── sanitizer.ts       ← sanitizeForRole (strip modal/profit untuk non-Owner)
│   │   │   ├── pagination.ts      ← Pagination helpers
│   │   │   ├── audit.ts           ← writeAuditLog
│   │   │   ├── response.ts        ← JsonResponse class
│   │   │   └── index.ts
│   │   └── validators/
│   │       ├── auth.validator.ts       ← Zod schema auth & user
│   │       ├── customer.validator.ts   ← Zod schema customer & WA transform
│   │       ├── store.validator.ts      ← Zod schema store CRUD
│   │       ├── batch.validator.ts      ← Zod schema batch CRUD, status, rate
│   │       └── order.validator.ts      ← Zod schema order & order-item
│   ├── test/                      ← Test Suite
│   │   ├── helpers/
│   │   │   └── mock-store.ts      ← In-memory test repository harness
│   │   ├── unit/
│   │   │   ├── utils.test.ts      ← Unit tests utilitas
│   │   │   └── domain.test.ts     ← Unit tests Tahap 4 (pricing, allocation, profit, state machine)
│   │   └── integration/
│   │       ├── auth-user.test.ts   ← End-to-end integration auth & user
│   │       ├── customer.test.ts    ← End-to-end integration customer CRM
│   │       ├── store-batch.test.ts ← End-to-end integration store & batch
│   │       ├── order.test.ts       ← End-to-end integration order & item (Tahap 5)
│   │       └── health.test.ts      ← Health check probe test
│   ├── config.yaml
│   ├── .env / .env.example
│   ├── prisma7.config.ts
│   ├── package.json
│   └── tsconfig.json
├── TODO.md                        ← Roadmap & checklist PRD v2
└── DOCUMENTATION.md               ← File ini
```

---

## 2. Konfigurasi & Environment

### File: `src/config/index.ts`
Loader terintegrasi YAML + `.env` + Zod fail-fast:
```typescript
import { config } from "./src/config/index.js";

config.server.port           // 3000
config.db.url                // postgresql://...
config.auth.jwtAccessSecret  // secret access token
config.auth.jwtRefreshSecret // secret refresh token
config.auth.bcryptSaltRounds // 12
config.security.apiKey       // x-api-key secret
```

---

## 3. Database & Prisma

### Model Terdaftar di `prisma/schema.prisma`:
1. **`User`**:
   - `id`: UUID (PK)
   - `email`: String (unik, lowercase)
   - `name`: String
   - `password`: String (bcrypt hash)
   - `role`: Enum `Role` (`OWNER`, `ADMIN`)
   - `isActive`: Boolean (`true`)
   - `mustChangePassword`: Boolean (`false`)
   - `lastLoginAt`: DateTime?
2. **`RefreshToken`**:
   - `id`: UUID (PK)
   - `userId`: String (FK ke `User`, cascade delete)
   - `tokenHash`: String (SHA-256 hash unik)
   - `expiresAt`: DateTime
   - `revokedAt`: DateTime?
   - `userAgent`: String?
   - `ip`: String?
3. **`AuditLog`**:
   - `id`: UUID (PK)
   - `actorId`: String? (FK ke `User`)
   - `entity`: String
   - `entityId`: String
   - `action`: String
   - `before`: JSONB?
   - `after`: JSONB?
4. **`Customer`**:
   - `id`: UUID (PK)
   - `name`: String
   - `phoneWa`: String (unik, format standar `628...`)
   - `socialMedia`: String?
   - `address`: String?
   - `city`: String?
   - `province`: String?
   - `postalCode`: String?
   - `recipientName`: String?
   - `tag`: Enum `CustomerTag` (`REGULAR`, `VIP`, `WARNING`)
   - `mustPayFull`: Boolean (`false`) — customer ini wajib bayar 100% sebelum masuk daftar beli
   - `waOptIn`: Boolean (`true`)
   - `waOptInAt`: DateTime?
   - `notes`: String?
   - `deletedAt`: DateTime? (soft delete)
5. **`Store`** (Tahap 3):
   - `id`: UUID (PK)
   - `code`: String (unik, uppercase, e.g. `IHERB`)
   - `name`: String
   - `baseUrl`: String?
   - `currencyCode`: String (e.g. `USD`, `MYR`)
   - `isActive`: Boolean (`true`)
6. **`Batch`** (Tahap 3):
   - `id`: UUID (PK)
   - `storeId`: String (FK ke `Store`)
   - `code`: String (unik)
   - `name`: String
   - `currencyCode`: String
   - `visaRate`: Decimal(18,4) — kurs acuan Visa
   - `visaRateDate`: DateTime?
   - `rateIdr`: Decimal(18,4) — kurs ke customer (default = visaRate)
   - `feeType`: Enum `FeeType` (`FIXED`, `PERCENT`)
   - `feeValue`: Decimal(18,4)
   - `roundingIdr`: Int (default 100)
   - `minPaidPercent`: Int (default 50)
   - `allocateBy`: Enum `AllocateBy` (`WEIGHT`, `VALUE`, `EQUAL`)
   - `cutoffAt`: DateTime?
   - `storeEndsAt`: DateTime?
   - `status`: Enum `BatchStatus` (`OPEN`, `CLOSED`, `ORDERED`, `ARRIVED`, `DONE`, `CANCELLED`)
   - `storeOrderNo`: String?
   - `actualCostForeign`: Decimal(18,4)?
   - `actualRateIdr`: Decimal(18,4)?
   - `invoiceSeq`: Int (default 0)
7. **`BatchCost`** (Tahap 3):
   - `id`: UUID (PK)
   - `batchId`: String (FK ke `Batch`)
   - `type`: Enum `BatchCostType` (`INTL_SHIPPING`, `FORWARDER`, `CUSTOMS`, `OTHER`)
   - `amountIdr`: Int
   - `note`: String?
8. **`Order`** (Tahap 5):
   - `id`: UUID (PK), `invoiceCode` (`JO-{BATCH}-{SEQ4}`, unik)
   - `batchId`, `customerId`, `createdById?`
   - `shipName`, `shipPhone`, `shipAddress?` (snapshot customer)
   - `status`: Enum `OrderStatus` (`OPEN`, `PURCHASED`, `ARRIVED`, `SHIPPED`, `DONE`, `CANCELLED`)
   - `discount`, `itemsTotal`, `feesTotal`, `totalAmount`, `paidAmount` (Int Rupiah)
   - `paymentStatus`: Enum `PaymentStatus` (`UNPAID`, `PARTIAL`, `PAID`, `OVERPAID`)
   - `courier?`, `trackingNumber?`, `localShippingCost`, `invoiceIssuedAt?`, `cancelReason?`, `deletedAt?`
9. **`OrderItem`** (Tahap 5):
   - `id`: UUID (PK), `orderId` (FK ke `Order`, cascade delete)
   - `name`, `url?`, `qty`, `priceForeign` (`Decimal(18,4)`), `rateSnapshot` (`Decimal(18,4)`), `unitPriceIdr` (`Int`), `feeIdr` (`Int`), `weightG?`, `status` (`PENDING`, `ORDERED`, `ARRIVED`, `CANCELLED`), `note?`
10. **`OrderFee`** (Tahap 5):
   - `id`: UUID (PK), `orderId` (FK ke `Order`, cascade delete)
   - `type`: Enum `OrderFeeType` (`INTL_SHIPPING`, `FORWARDER`, `CUSTOMS`, `LOCAL_SHIPPING`, `OTHER`), `amountIdr`, `isBilled`, `isManual`, `note?`

---

## 4. Konstanta & Tipe Global

### File: `src/constants/index.ts`
- **`USER_ROLES`**: `OWNER`, `ADMIN` (PRD v2: hanya 2 role).
- **`CUSTOMER_TAGS`**: `REGULAR`, `VIP`, `WARNING`.
- **`FEE_TYPES`**: `FIXED`, `PERCENT`.
- **`ALLOCATE_BY`**: `WEIGHT`, `VALUE`, `EQUAL`.
- **`BATCH_STATUSES` / `BATCH_STATUS_TRANSITIONS`**: `OPEN`, `CLOSED`, `ORDERED`, `ARRIVED`, `DONE`, `CANCELLED`.
- **`ORDER_STATUSES` / `ORDER_STATUS_TRANSITIONS`**: `OPEN`, `PURCHASED`, `ARRIVED`, `SHIPPED`, `DONE`, `CANCELLED`.
- **`ITEM_STATUSES` / `ITEM_STATUS_TRANSITIONS`**: `PENDING`, `ORDERED`, `ARRIVED`, `CANCELLED`.
- **`PAYMENT_STATUSES`**: `UNPAID`, `PARTIAL`, `PAID`, `OVERPAID`.
- **`BATCH_COST_TYPES`** & **`ORDER_FEE_TYPES`**.
- **`ERROR_CODES`**:
  `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `DUPLICATE_PHONE`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS`, `USER_INACTIVE`, `PASSWORD_CHANGE_REQUIRED`, `LAST_OWNER_PROTECTED`, `RATE_LIMITED`, `BATCH_CLOSED`, `INVALID_STATE_TRANSITION`, `PAYMENT_ALREADY_VOID`, `RECAP_LOCKED`, `ALLOCATION_MISMATCH`, `INTERNAL_ERROR`.

---

## 5. Utilities & Domain (Tahap 4)

| File | Utilitas Utama | Fungsi & Kepatuhan PRD |
|---|---|---|
| `src/utils/phone.ts` | `normalizePhoneWa(raw)` | Normalisasi WA ke format internasional `628...`, tolak non-seluler atau panjang abnormal. |
| `src/utils/password.ts` | `hashPassword`, `comparePassword`, `comparePasswordDummy`, `validatePasswordPolicy` | Hash bcrypt (cost 12), verifikasi anti-timing attack, validasi minimal 8 karakter dengan huruf & angka. |
| `src/utils/rate-limiter.ts` | `InMemoryRateLimiter`, `loginRateLimiter` | Sliding window in-memory limiter: 5 gagal / 15 menit per IP + Email. |
| `src/utils/sanitizer.ts` | `sanitizeForRole(role, data)` | Menghapus rekursif field `actualCostForeign`, `actualRateIdr`, `costs`, `profit` untuk non-Owner (PRD v2 §8). |
| `src/utils/pagination.ts` | `parsePaginationParams`, `buildPaginationMeta` | Parsing standar `page` & `limit` (default 20, max 100). |
| `src/utils/money.ts` | `roundUpTo`, `multiplyAndRoundUp`, `parseDecimalToScaled4` | Pembulatan ke atas Rp 100 & aritmetika presisi BigInt tanpa float drift. |
| `src/utils/audit.ts` | `writeAuditLog(input)` | Mencatat jejak audit ke tabel `audit_logs`. |
| `src/utils/error.ts` | `AppError` | Kelas error terstandarisasi dengan `statusCode`, `code`, dan `details`. |
| `src/utils/response.ts` | `JsonResponse` | Handler respons JSON seragam. |
| `src/domain/pricing.ts` | `calculateUnitPriceIdr`, `calculateUnitFeeIdr`, `calculateLineTotal`, `calculateItemPricing` | Hitung harga jual IDR (pembulatan ke atas), fee jasa FIXED/PERCENT, line total (`CANCELLED` = 0). |
| `src/domain/orderTotals.ts` | `calculateOrderTotals`, `derivePaymentStatus` | Hitung subtotal item + biaya − diskon, sisa, status bayar (`UNPAID/PARTIAL/PAID/OVERPAID`). |
| `src/domain/allocation.ts` | `allocateBatchCost` | Bagi biaya proporsional metode sisa terbesar (WEIGHT/VALUE/EQUAL, kelipatan Rp 100, Σ = total). |
| `src/domain/profit.ts` | `calculateBatchProfit` | Profit batch = tagihan − (actualCostForeign × actualRateIdr) − Σ biaya batch + rincian. |
| `src/domain/stateMachine.ts` | `validateBatchTransition`, `validateOrderTransition`, `validateItemTransition`, `deriveOrderStatusFromItems` | Validasi peta transisi & status order otomatis dari item (`PURCHASED`/`ARRIVED`). |
| `src/domain/invoice.ts` | `formatInvoiceCode` | Format nomor invoice `JO-{KODEBATCH}-{URUT4}`. |

---

## 6. Middlewares

1. **`apiKeyMiddleware`**:
   - Memvalidasi header `x-api-key` menggunakan perbandingan konstan `crypto.timingSafeEqual`.
2. **`authenticate`**:
   - Memvalidasi JWT Bearer token.
   - Mengambil status user terbaru dari DB. Jika akun dinonaktifkan (`isActive === false`), otomatis ditolak `403 USER_INACTIVE`.
   - Jika `mustChangePassword === true`, memblokir akses ke rute operasional selain `/auth/me`, `/auth/me/password`, dan `/auth/logout` dengan `403 PASSWORD_CHANGE_REQUIRED`.
3. **`authorize(...roles)`**:
   - Memeriksa hak akses peran (RBAC). PRD v2 hanya `OWNER` dan `ADMIN`.

---

## 7. Validators (Zod)

- **Auth & User**:
  - `loginSchema`: validasi email & password tidak kosong.
  - `registerSchema`: validasi password minimal 8 huruf + angka, role OWNER/ADMIN.
  - `changePasswordSchema`: oldPassword + newPassword (sesuai policy).
  - `createUserSchema`: nama, email, role (OWNER/ADMIN), password awal opsional.
  - `updateUserSchema`: nama, email, role.
  - `updateUserStatusSchema`: `isActive` boolean.
- **Customer CRM**:
  - `createCustomerSchema`: validasi nama (min 2), nomor WhatsApp ditransformasi otomatis via `normalizePhoneWa`, tag enum, dll.
  - `quickCreateCustomerSchema`: input cepat nama + WhatsApp saja.
  - `updateCustomerSchema`: opsi pembaruan data parsial.
- **Store** (Tahap 3):
  - `createStoreSchema`: code (unik, uppercase), name, baseUrl?, currencyCode, isActive.
  - `updateStoreSchema`: name?, baseUrl?, currencyCode?, isActive?.
- **Batch** (Tahap 3):
  - `createBatchSchema`, `updateBatchSchema`, `updateBatchStatusSchema`, `updateBatchRateSchema`.
- **Order & OrderItem** (Tahap 5):
  - `createOrderSchema`, `updateOrderSchema`, `cancelOrderSchema`, `addOrderItemSchema`, `updateOrderItemSchema`, `deleteOrderItemSchema`, `updateOrderItemStatusSchema`.

---

## 8. Repository Layer

1. **`userRepository`**: `findByEmail`, `findById`, `findMany`, `create`, `update`, `updateLastLogin`, `updatePassword`, `updateStatus`, `countActiveOwners`.
2. **`refreshTokenRepository`**: `create`, `findByToken`, `revokeToken`, `revokeAllUserTokens`.
3. **`customerRepository`**: `create`, `findById`, `findByPhoneWa`, `findMany`, `update`, `softDelete`.
4. **`storeRepository`**: `findById`, `findByCode`, `findMany`, `create`, `update`.
5. **`batchRepository`**: `findById`, `findByCode`, `findMany`, `create`, `update`, `updateStatus`, `updateRate`, `incrementInvoiceSeq`.
6. **`orderRepository`** (Tahap 5): `findById`, `findItemById`, `findMany`, `findByCustomerId`, `createWithItems`, `updateOrderAndRecalc`, `cancelOrderAndRecalc`, `addItemAndRecalc`, `updateItemAndRecalc`, `deleteItemAndRecalc`, `updateItemStatusAndRecalc`.

---

## 9. Service Layer

1. **`authService`**: `login`, `refreshToken`, `changePassword`, `logout`.
2. **`userService`**: `listUsers`, `createUser`, `updateUser`, `toggleStatus`, `resetPassword`. Proteksi `LAST_OWNER_PROTECTED`.
3. **`customerService`**: `listCustomers`, `createCustomer`, `quickCreateCustomer`, `updateCustomer`, `deleteCustomer`, `getCustomerOrders` (agregasi order aktif).
4. **`storeService`**: `listStores`, `getStoreById`, `createStore`, `updateStore`.
5. **`batchService`**: `listBatches`, `getBatchById`, `createBatch`, `updateBatch`, `updateBatchStatus`, `updateBatchRate`.
6. **`orderService`** (Tahap 5): `listOrders`, `getOrderById`, `createOrder` (cek `OPEN` & `cutoffAt`, snapshot alamat, invoice atomik), `updateOrder`, `cancelOrder`, `addItem`, `updateItem` (pertahankan `rateSnapshot`), `deleteItem`, `updateItemStatus` (otomatis `PURCHASED`/`ARRIVED`), `getSummaryText`.

---

## 10. Controller Layer

1. **`authController`**: login, register (ditutup 403), me, me/password, refresh, logout.
2. **`userController`**: list, create, detail, update, toggle status, reset password.
3. **`customerController`**: list, create, quickCreate, detail, update, soft-delete, customer orders. `sanitizeForRole`.
4. **`storeController`**: list, getById, create, update.
5. **`batchController`**: list, getById, create, update, updateStatus, updateRate. `sanitizeForRole`.
6. **`orderController`** (Tahap 5): list, getById, create, update, cancel, summaryText, addItem, updateItem, deleteItem, updateItemStatus. `sanitizeForRole`.

---

## 11. Routes & Endpoint Catalog

Semua rute diawali prefix `/api/v1` dan diproteksi header `x-api-key`.

| Method | Endpoint | Hak Akses (Role) | Keterangan |
|---|---|---|---|
| `GET` | `/health` | Publik | Health probe & DB connectivity check (`SELECT 1`) |
| `POST` | `/auth/login` | Publik | Login pengguna (rate limited: 5 gagal/15 menit) |
| `POST` | `/auth/register` | Ditutup (`403`) | Registrasi publik ditutup (buat user lewat `POST /users`) |
| `POST` | `/auth/refresh` | Publik | Rotasi token (dukung multi-device & reuse detection) |
| `GET` | `/auth/me` | Terautentikasi | Profil pengguna saat ini |
| `PATCH` | `/auth/me/password` | Terautentikasi | Ganti password mandiri |
| `POST` | `/auth/logout` | Terautentikasi | Invalidate sesi refresh token |
| `GET` | `/users` | `OWNER` | Daftar pengguna dengan filter & paginasi |
| `POST` | `/users` | `OWNER` | Pembuatan user oleh Owner |
| `GET` | `/users/:id` | `OWNER` | Detail data user |
| `PATCH` | `/users/:id` | `OWNER` | Update nama/role user |
| `PATCH` | `/users/:id/status` | `OWNER` | Aktif/nonaktifkan user |
| `POST` | `/users/:id/reset-password` | `OWNER` | Reset password user |
| `GET` | `/customers` | `OWNER`, `ADMIN` | Daftar customer |
| `POST` | `/customers` | `OWNER`, `ADMIN` | Tambah data lengkap customer |
| `POST` | `/customers/quick` | `OWNER`, `ADMIN` | Tambah cepat customer (nama + WA) |
| `GET` | `/customers/:id` | `OWNER`, `ADMIN` | Detail data customer |
| `PATCH` | `/customers/:id` | `OWNER`, `ADMIN` | Pembaruan data customer |
| `DELETE` | `/customers/:id` | `OWNER`, `ADMIN` | Soft-delete customer |
| `GET` | `/customers/:id/orders` | `OWNER`, `ADMIN` | Riwayat pesanan & sisa tagihan |
| `GET` | `/stores` | Terautentikasi | Daftar store |
| `GET` | `/stores/:id` | Terautentikasi | Detail store |
| `POST` | `/stores` | `OWNER` | Buat store baru |
| `PATCH` | `/stores/:id` | `OWNER` | Update store |
| `GET` | `/batches` | Terautentikasi | Daftar batch (filter: storeId, status) |
| `GET` | `/batches/:id` | Terautentikasi | Detail batch + store + costs |
| `POST` | `/batches` | `OWNER` | Buat batch baru |
| `PATCH` | `/batches/:id` | `OWNER` | Update data batch |
| `PATCH` | `/batches/:id/status` | `OWNER` | Ubah status batch (peta transisi) |
| `PUT` | `/batches/:id/rate` | `OWNER` | Ubah kurs batch (item lama tidak terpengaruh) |
| `GET` | `/orders` | `OWNER`, `ADMIN` | Daftar order (filter: batchId, customerId, status, paymentStatus, q) |
| `POST` | `/orders` | `OWNER`, `ADMIN` | Buat order baru + item awal (Owner boleh override cut-off + alasan) |
| `GET` | `/orders/:id` | `OWNER`, `ADMIN` | Detail order lengkap (items, fees, customer, batch) |
| `PATCH` | `/orders/:id` | `OWNER`, `ADMIN` | Update alamat pengiriman / diskon order |
| `POST` | `/orders/:id/cancel` | `OWNER`, `ADMIN` | Batalkan order (alasan wajib, recalc total/OVERPAID) |
| `GET` | `/orders/:id/summary-text` | `OWNER`, `ADMIN` | Teks ringkasan order format WhatsApp |
| `POST` | `/orders/:id/items` | `OWNER`, `ADMIN` | Tambah item ke order (snapshot `rateIdr` saat ini) |
| `PATCH` | `/order-items/:id` | `OWNER`, `ADMIN` | Ubah item (sebelum batch `ORDERED`; setelahnya Owner + alasan) |
| `DELETE` | `/order-items/:id` | `OWNER`, `ADMIN` | Hapus item (sebelum batch `ORDERED`; setelahnya Owner + alasan) |
| `PATCH` | `/order-items/:id/status` | `OWNER`, `ADMIN` | Ubah status item (otomatis turunkan `PURCHASED`/`ARRIVED`) |

---

## 12. Sample Request API (Semua Route)

Variabel umum:
```bash
BASE="http://localhost:3000/api/v1"
KEY="jastipops-secure-api-key-2026"
TOKEN="<accessToken>"
```

### A. System & Auth
```bash
# 1. GET /health
curl -s "$BASE/health" -H "x-api-key: $KEY"

# 2. POST /auth/login
curl -s -X POST "$BASE/auth/login" -H "x-api-key: $KEY" -H "Content-Type: application/json" \
  -d '{"email":"owner@jastipops.com","password":"Password123!"}'

# 3. POST /auth/register (ditutup 403 — gunakan POST /users)
curl -s -X POST "$BASE/auth/register" -H "x-api-key: $KEY" -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"test@jastipops.com","password":"Password123!"}'

# 4. POST /auth/refresh
curl -s -X POST "$BASE/auth/refresh" -H "x-api-key: $KEY" -H "Content-Type: application/json" \
  -d '{"refreshToken":"<refreshToken>"}'

# 5. GET /auth/me
curl -s "$BASE/auth/me" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 6. PATCH /auth/me/password
curl -s -X PATCH "$BASE/auth/me/password" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"oldPassword":"Password123!","newPassword":"NewPassword123!"}'

# 7. POST /auth/logout
curl -s -X POST "$BASE/auth/logout" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"refreshToken":"<refreshToken>"}'
```

### B. Users (Owner Only)
```bash
# 8. GET /users
curl -s "$BASE/users?page=1&limit=20&role=ADMIN&isActive=true" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 9. POST /users
curl -s -X POST "$BASE/users" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Admin Baru","email":"admin2@jastipops.com","role":"ADMIN"}'

# 10. GET /users/:id
curl -s "$BASE/users/<userId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 11. PATCH /users/:id
curl -s -X PATCH "$BASE/users/<userId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"name":"Admin Utama","role":"ADMIN"}'

# 12. PATCH /users/:id/status
curl -s -X PATCH "$BASE/users/<userId>/status" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"isActive":false}'

# 13. POST /users/:id/reset-password
curl -s -X POST "$BASE/users/<userId>/reset-password" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{}'
```

### C. Customers (Owner, Admin)
```bash
# 14. GET /customers
curl -s "$BASE/customers?q=rina&tag=VIP&page=1&limit=20" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 15. POST /customers
curl -s -X POST "$BASE/customers" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Rina Wijaya","phoneWa":"081233445566","address":"Jl. Sudirman 10","city":"Jakarta","postalCode":"12190","tag":"VIP","mustPayFull":false}'

# 16. POST /customers/quick
curl -s -X POST "$BASE/customers/quick" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"name":"Budi","phoneWa":"+62 813 4455 6677"}'

# 17. GET /customers/:id
curl -s "$BASE/customers/<customerId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 18. PATCH /customers/:id
curl -s -X PATCH "$BASE/customers/<customerId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"mustPayFull":true,"notes":"Wajib lunas dulu"}'

# 19. DELETE /customers/:id (soft delete)
curl -s -X DELETE "$BASE/customers/<customerId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 20. GET /customers/:id/orders
curl -s "$BASE/customers/<customerId>/orders" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"
```

### D. Stores & Batches
```bash
# 21. GET /stores
curl -s "$BASE/stores?isActive=true" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 22. GET /stores/:id
curl -s "$BASE/stores/<storeId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 23. POST /stores (Owner)
curl -s -X POST "$BASE/stores" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code":"AMAZON","name":"Amazon US","baseUrl":"https://www.amazon.com","currencyCode":"USD"}'

# 24. PATCH /stores/:id (Owner)
curl -s -X PATCH "$BASE/stores/<storeId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"name":"Amazon USA","isActive":true}'

# 25. GET /batches
curl -s "$BASE/batches?storeId=<storeId>&status=OPEN" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 26. GET /batches/:id
curl -s "$BASE/batches/<batchId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 27. POST /batches (Owner)
curl -s -X POST "$BASE/batches" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"storeId":"<storeId>","code":"IHB-2611","name":"iHerb Nov 2026","currencyCode":"USD","visaRate":16350,"rateIdr":16350,"feeType":"FIXED","feeValue":15000,"roundingIdr":100,"minPaidPercent":50,"allocateBy":"WEIGHT","cutoffAt":"2026-12-01T10:00:00Z","storeEndsAt":"2026-12-05T10:00:00Z"}'

# 28. PATCH /batches/:id (Owner)
curl -s -X PATCH "$BASE/batches/<batchId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"name":"iHerb Nov 2026 Ext","minPaidPercent":100}'

# 29. PATCH /batches/:id/status (Owner; mundur wajib reason)
curl -s -X PATCH "$BASE/batches/<batchId>/status" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"status":"CLOSED"}'

# 30. PUT /batches/:id/rate (Owner; hanya ubah item baru)
curl -s -X PUT "$BASE/batches/<batchId>/rate" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"rateIdr":16500}'
```

### E. Orders & Order Items (Owner, Admin)
```bash
# 31. GET /orders
curl -s "$BASE/orders?batchId=<batchId>&status=OPEN&q=JO-" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 32. POST /orders
curl -s -X POST "$BASE/orders" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"batchId":"<batchId>","customerId":"<customerId>","discount":0,"items":[{"name":"Omega 3","url":"https://www.iherb.com/pr/123","qty":2,"priceForeign":25,"weightG":200,"note":"Botol 100 softgel"}]}'

# 33. GET /orders/:id
curl -s "$BASE/orders/<orderId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 34. PATCH /orders/:id
curl -s -X PATCH "$BASE/orders/<orderId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"shipAddress":"Jl. Thamrin No. 5, Jakarta","discount":10000}'

# 35. POST /orders/:id/cancel
curl -s -X POST "$BASE/orders/<orderId>/cancel" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"reason":"Customer batal pesan"}'

# 36. GET /orders/:id/summary-text
curl -s "$BASE/orders/<orderId>/summary-text" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN"

# 37. POST /orders/:id/items
curl -s -X POST "$BASE/orders/<orderId>/items" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Vitamin D3","qty":1,"priceForeign":12.5,"weightG":100}'

# 38. PATCH /order-items/:id
curl -s -X PATCH "$BASE/order-items/<itemId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"qty":3,"note":"Ubah jadi 3 botol"}'

# 39. DELETE /order-items/:id
curl -s -X DELETE "$BASE/order-items/<itemId>" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{}'

# 40. PATCH /order-items/:id/status
curl -s -X PATCH "$BASE/order-items/<itemId>/status" -H "x-api-key: $KEY" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"status":"ORDERED"}'
```

### F. Client Portal Stubs (Public, tanpa `x-api-key`)
```bash
# 41. GET /client/health
curl -s "$BASE/client/health"
# 42. GET /client/campaigns/active
curl -s "$BASE/client/campaigns/active"
# 43. GET /client/deals
curl -s "$BASE/client/deals"
# 44. GET /client/orders/track
curl -s "$BASE/client/orders/track?invoiceCode=JO-IHB-2611-0001&phoneLast4=5566"
# 45. POST /client/orders/:invoiceCode/payment-proof
curl -s -X POST "$BASE/client/orders/JO-IHB-2611-0001/payment-proof"
# 46. GET /client/orders/:invoiceCode/invoice
curl -s "$BASE/client/orders/JO-IHB-2611-0001/invoice"
```

---

## 13. Respons API — Format Standar

### Sukses (200 / 201)
```json
{
  "success": true,
  "message": "Operasi berhasil",
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "totalPages": 3,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

### Error
```json
{
  "success": false,
  "error": {
    "code": "BATCH_CLOSED",
    "message": "Batch sudah ditutup",
    "details": { ... }
  }
}
```

---

## 14. Alur Autentikasi & Keamanan

### Proteksi Keamanan yang Ditegakkan:
1. **Timing Attack & User Enumeration**: Hash dummy pada email tak ditemukan.
2. **Brute-Force Rate Limiting**: 5 gagal per 15 menit per IP + Email → `429`.
3. **Multi-device Session & Refresh Token Rotation**: Token reuse = revoke semua sesi.
4. **Proteksi Akun Nonaktif**: Cek `isActive` tiap request → `403 USER_INACTIVE`.
5. **Kebijakan Ganti Password Pertama Kali**: `mustChangePassword: true` → hanya boleh akses `/auth/me`, `/auth/me/password`, `/auth/logout`.
6. **Proteksi Owner Terakhir**: Owner terakhir tidak boleh dinonaktifkan atau diturunkan role.
7. **Sanitasi Respons per Role**: Non-Owner tidak menerima field `actualCostForeign`, `actualRateIdr`, `costs`, `profit` (PRD v2 §8).

---

## 15. Pengujian Otomatis (Automated Testing)

### Menjalankan Seluruh Test Suite:
```bash
cd server
npm test
```

### Ringkasan Cakupan Test Suite:
- **Unit Tests (`test/unit/utils.test.ts` & `test/unit/domain.test.ts`)**:
  - Normalisasi nomor WhatsApp, kebijakan password, rate limiter, sanitasi per role, paginasi.
  - Tahap 4: pembulatan `roundUpTo` Rp 100, contoh PRD (`847.600`), `PERCENT` fee, `CANCELLED` = 0, alokasi sisa terbesar (`WEIGHT`/`VALUE`/`EQUAL`), profit batch, format invoice `JO-{BATCH}-{SEQ4}`, state machine.
- **Integration Tests Tahap 1 (`test/integration/auth-user.test.ts`)**:
  - `x-api-key`, penutupan `/auth/register`, login, rate limit, JWT, refresh rotation, RBAC `/users`, `LAST_OWNER_PROTECTED`.
- **Integration Tests Tahap 2 (`test/integration/customer.test.ts`)**:
  - RBAC customer, normalisasi WA, duplikasi, pencarian, soft-delete, `mustPayFull`.
- **Integration Tests Tahap 3 (`test/integration/store-batch.test.ts`)**:
  - RBAC store & batch, validasi `cutoffAt < storeEndsAt`, transisi status (`409 INVALID_STATE_TRANSITION`), ubah kurs & sanitasi Admin.
- **Integration Tests Tahap 5 (`test/integration/order.test.ts`)**:
  - Tolak order lewat cut-off (`409 BATCH_CLOSED`) & override Owner, invoice atomik, snapshot `rateSnapshot` saat kurs berubah, status otomatis `PURCHASED`/`ARRIVED`, item batal memicu `OVERPAID`, ringkasan WA, dan agregasi `GET /customers/:id/orders`.
- **Health Check Probe (`test/integration/health.test.ts`)**.
