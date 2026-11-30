# JastipOps Backend — Developer Documentation

> Versi dokumen: **2.0** · Terakhir diperbarui: **2026-11-30**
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
12. [Respons API — Format Standar](#12-respons-api--format-standar)
13. [Alur Autentikasi & Keamanan](#13-alur-autentikasi--keamanan)
14. [Pengujian Otomatis (Automated Testing)](#14-pengujian-otomatis-automated-testing)

---

## 1. Arsitektur & Struktur Folder

```
jastip/
├── server/                        ← Backend (Node.js + Hono)
│   ├── prisma/
│   │   ├── schema.prisma          ← Model DB (User, RefreshToken, AuditLog, Customer, Store, Batch, BatchCost)
│   │   ├── seed.ts                ← Seed data awal (Owner, Admin, Store IHERB)
│   │   └── migrations/            ← File SQL migrasi
│   ├── src/
│   │   ├── app.ts                 ← Hono app instance + global middleware & error handler
│   │   ├── index.ts               ← Entry point (node-server)
│   │   ├── config/
│   │   │   └── index.ts           ← Config loader (YAML + .env + Zod fail-fast)
│   │   ├── constants/
│   │   │   └── index.ts           ← USER_ROLES, CUSTOMER_TAGS, FEE_TYPES, ALLOCATE_BY, BATCH_STATUSES, BATCH_STATUS_TRANSITIONS, BATCH_COST_TYPES, HTTP_STATUS, ERROR_CODES
│   │   ├── controllers/
│   │   │   ├── auth.controller.ts     ← Handler HTTP Auth
│   │   │   ├── user.controller.ts     ← Handler HTTP User Management
│   │   │   ├── customer.controller.ts ← Handler HTTP Customer CRM
│   │   │   ├── store.controller.ts    ← Handler HTTP Store CRUD
│   │   │   └── batch.controller.ts    ← Handler HTTP Batch CRUD + status + rate
│   │   ├── db/
│   │   │   └── client.ts          ← Singleton Prisma client (@prisma/adapter-pg)
│   │   ├── middlewares/
│   │   │   ├── api-key.middleware.ts  ← Validasi x-api-key timingSafeEqual
│   │   │   ├── auth.middleware.ts     ← authenticate (JWT) & authorize (RBAC: OWNER, ADMIN)
│   │   │   └── index.ts
│   │   ├── repositories/
│   │   │   ├── user.repository.ts          ← Data access User
│   │   │   ├── refresh-token.repository.ts ← Data access Multi-device Refresh Tokens
│   │   │   ├── customer.repository.ts      ← Data access Customer (Soft Delete)
│   │   │   ├── store.repository.ts         ← Data access Store
│   │   │   └── batch.repository.ts         ← Data access Batch + BatchCost
│   │   ├── routes/
│   │   │   ├── index.ts           ← /health probe + modular router mount
│   │   │   ├── auth.routes.ts     ← Route autentikasi (/auth)
│   │   │   ├── user.routes.ts     ← Route user management (/users)
│   │   │   ├── customer.routes.ts ← Route customer CRM (/customers)
│   │   │   ├── store.routes.ts    ← Route store management (/stores)
│   │   │   ├── batch.routes.ts    ← Route batch management (/batches)
│   │   │   └── client.routes.ts   ← Stub portal pelanggan (belum masuk PRD v2)
│   │   ├── services/
│   │   │   ├── auth.service.ts     ← Business logic autentikasi & token rotation
│   │   │   ├── user.service.ts     ← Business logic user CRUD & LAST_OWNER_PROTECTED
│   │   │   ├── customer.service.ts ← Business logic customer CRM & duplicate detection
│   │   │   ├── store.service.ts    ← Business logic store CRUD
│   │   │   └── batch.service.ts    ← Business logic batch CRUD, status transition, rate change
│   │   ├── utils/
│   │   │   ├── error.ts           ← AppError class & factories
│   │   │   ├── jwt.ts             ← Generate & verify JWT (dengan jti unique nonce)
│   │   │   ├── password.ts        ← Hash, compare, anti-timing dummy, password policy
│   │   │   ├── phone.ts           ← Normalisasi WA ke format 628...
│   │   │   ├── rate-limiter.ts    ← InMemoryRateLimiter sliding window
│   │   │   ├── sanitizer.ts       ← sanitizeForRole (strip modal/profit untuk non-Owner)
│   │   │   ├── pagination.ts      ← Pagination helpers
│   │   │   ├── audit.ts           ← writeAuditLog
│   │   │   ├── response.ts        ← JsonResponse class
│   │   │   └── index.ts
│   │   └── validators/
│   │       ├── auth.validator.ts     ← Zod schema auth & user
│   │       ├── customer.validator.ts ← Zod schema customer & WA transform
│   │       ├── store.validator.ts    ← Zod schema store CRUD
│   │       └── batch.validator.ts    ← Zod schema batch CRUD, status, rate
│   ├── test/                      ← Test Suite
│   │   ├── helpers/
│   │   │   └── mock-store.ts      ← In-memory test repository harness
│   │   ├── unit/
│   │   │   └── utils.test.ts      ← Unit tests utilitas
│   │   └── integration/
│   │       ├── auth-user.test.ts   ← End-to-end integration auth & user
│   │       ├── customer.test.ts    ← End-to-end integration customer CRM
│   │       ├── store-batch.test.ts ← End-to-end integration store & batch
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

---

## 4. Konstanta & Tipe Global

### File: `src/constants/index.ts`
- **`USER_ROLES`**: `OWNER`, `ADMIN` (PRD v2: hanya 2 role).
- **`CUSTOMER_TAGS`**: `REGULAR`, `VIP`, `WARNING`.
- **`FEE_TYPES`**: `FIXED`, `PERCENT`.
- **`ALLOCATE_BY`**: `WEIGHT`, `VALUE`, `EQUAL`.
- **`BATCH_STATUSES`**: `OPEN`, `CLOSED`, `ORDERED`, `ARRIVED`, `DONE`, `CANCELLED`.
- **`BATCH_STATUS_TRANSITIONS`**: peta transisi maju yang diizinkan.
- **`BATCH_COST_TYPES`**: `INTL_SHIPPING`, `FORWARDER`, `CUSTOMS`, `OTHER`.
- **`ERROR_CODES`**:
  `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `DUPLICATE_PHONE`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS`, `USER_INACTIVE`, `PASSWORD_CHANGE_REQUIRED`, `LAST_OWNER_PROTECTED`, `RATE_LIMITED`, `BATCH_CLOSED`, `INVALID_STATE_TRANSITION`, `PAYMENT_ALREADY_VOID`, `RECAP_LOCKED`, `ALLOCATION_MISMATCH`, `INTERNAL_ERROR`.

---

## 5. Utilities

| File | Utilitas Utama | Fungsi & Kepatuhan PRD |
|---|---|---|
| `src/utils/phone.ts` | `normalizePhoneWa(raw)` | Normalisasi WA ke format internasional `628...`, tolak non-seluler atau panjang abnormal. |
| `src/utils/password.ts` | `hashPassword`, `comparePassword`, `comparePasswordDummy`, `validatePasswordPolicy` | Hash bcrypt (cost 12), verifikasi anti-timing attack, validasi minimal 8 karakter dengan huruf & angka. |
| `src/utils/rate-limiter.ts` | `InMemoryRateLimiter`, `loginRateLimiter` | Sliding window in-memory limiter: 5 gagal / 15 menit per IP + Email. |
| `src/utils/sanitizer.ts` | `sanitizeForRole(role, data)` | Menghapus rekursif field `actualCostForeign`, `actualRateIdr`, `costs`, `profit` untuk non-Owner (PRD v2 §8). |
| `src/utils/pagination.ts` | `parsePaginationParams`, `buildPaginationMeta` | Parsing standar `page` & `limit` (default 20, max 100). |
| `src/utils/audit.ts` | `writeAuditLog(input)` | Mencatat jejak audit ke tabel `audit_logs`. |
| `src/utils/error.ts` | `AppError` | Kelas error terstandarisasi dengan `statusCode`, `code`, dan `details`. |
| `src/utils/response.ts` | `JsonResponse` | Handler respons JSON seragam. |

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
  - `createBatchSchema`: storeId, code, name, currencyCode, visaRate, rateIdr?, feeType, feeValue, cutoffAt?, storeEndsAt?; refine `cutoffAt < storeEndsAt`.
  - `updateBatchSchema`: partial update fields; refine `cutoffAt < storeEndsAt`.
  - `updateBatchStatusSchema`: status enum + reason opsional.
  - `updateBatchRateSchema`: rateIdr > 0.

---

## 8. Repository Layer

1. **`userRepository`**:
   - `findByEmail`, `findById`, `findMany`, `create`, `update`, `updateLastLogin`, `updatePassword`, `updateStatus`, `countActiveOwners`.
2. **`refreshTokenRepository`**:
   - `create`, `findByToken`, `revokeToken`, `revokeAllUserTokens`.
3. **`customerRepository`**:
   - `create`, `findById`, `findByPhoneWa`, `findMany`, `update`, `softDelete`.
4. **`storeRepository`** (Tahap 3):
   - `findById`, `findByCode`, `findMany`, `create`, `update`.
5. **`batchRepository`** (Tahap 3):
   - `findById`, `findByCode`, `findMany`, `create`, `update`, `updateStatus`, `updateRate`.

---

## 9. Service Layer

1. **`authService`**:
   - `login`: anti user-enumeration dummy hash, update `lastLoginAt`, multi-device token storage, audit log.
   - `refreshToken`: rotasi token, Token Reuse Detection / Family Invalidation.
   - `changePassword`: verifikasi password lama, enforce policy, revoke semua sesi.
   - `logout`: revoke refresh token spesifik atau semua token user.
2. **`userService`**:
   - `listUsers`, `createUser`, `updateUser`, `toggleStatus`, `resetPassword`. Proteksi `LAST_OWNER_PROTECTED`.
3. **`customerService`**:
   - `listCustomers`, `createCustomer`, `quickCreateCustomer`, `updateCustomer`, `deleteCustomer`, `getCustomerOrders`.
4. **`storeService`** (Tahap 3):
   - `listStores`: daftar store dengan filter.
   - `getStoreById`: detail store.
   - `createStore`: cek kode unik, audit.
   - `updateStore`: update + audit.
5. **`batchService`** (Tahap 3):
   - `listBatches`: daftar batch dengan filter storeId/status.
   - `getBatchById`: detail batch include store + costs.
   - `createBatch`: validasi store aktif, kode unik, `rateIdr` default = `visaRate`, audit.
   - `updateBatch`: partial update + audit.
   - `updateBatchStatus`: peta transisi maju (OPEN→CLOSED→ORDERED→ARRIVED→DONE|CANCELLED); mundur hanya Owner + alasan wajib.
   - `updateBatchRate`: ubah kurs + audit (tidak memengaruhi item lama yang sudah snapshot).

---

## 10. Controller Layer

1. **`authController`**: login, register, me, me/password, refresh, logout.
2. **`userController`**: list, create, detail, update, toggle status, reset password.
3. **`customerController`**: list, create, quickCreate, detail, update, soft-delete, customer orders. `sanitizeForRole`.
4. **`storeController`** (Tahap 3): list, getById, create, update.
5. **`batchController`** (Tahap 3): list, getById, create, update, updateStatus, updateRate. `sanitizeForRole`.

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

---

## 12. Respons API — Format Standar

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

## 13. Alur Autentikasi & Keamanan

### Proteksi Keamanan yang Ditegakkan:
1. **Timing Attack & User Enumeration**: Hash dummy pada email tak ditemukan.
2. **Brute-Force Rate Limiting**: 5 gagal per 15 menit per IP + Email → `429`.
3. **Multi-device Session & Refresh Token Rotation**: Token reuse = revoke semua sesi.
4. **Proteksi Akun Nonaktif**: Cek `isActive` tiap request → `403 USER_INACTIVE`.
5. **Kebijakan Ganti Password Pertama Kali**: `mustChangePassword: true` → hanya boleh akses `/auth/me`, `/auth/me/password`, `/auth/logout`.
6. **Proteksi Owner Terakhir**: Owner terakhir tidak boleh dinonaktifkan atau diturunkan role.
7. **Sanitasi Respons per Role**: Non-Owner tidak menerima field `actualCostForeign`, `actualRateIdr`, `costs`, `profit` (PRD v2 §8).

---

## 14. Pengujian Otomatis (Automated Testing)

### Menjalankan Seluruh Test Suite:
```bash
cd server
npm test
```

### Ringkasan Cakupan Test Suite:
- **Unit Tests (`test/unit/utils.test.ts`)**:
  - Normalisasi nomor WhatsApp.
  - Validasi kebijakan password.
  - Sliding-window rate limiter.
  - Sanitasi data per role (`OWNER` vs `ADMIN`).
  - Helper paginasi & kalkulasi metadata.
- **Integration Tests Tahap 1 (`test/integration/auth-user.test.ts`)**:
  - Proteksi trafik `x-api-key`.
  - Penutupan `POST /auth/register` (403).
  - Login, rate limiter, JWT, refresh token rotation, reuse detection.
  - Perubahan password, RBAC Owner vs Admin.
  - Proteksi `LAST_OWNER_PROTECTED`.
- **Integration Tests Tahap 2 (`test/integration/customer.test.ts`)**:
  - RBAC customer, normalisasi WA, duplikasi, pencarian, soft-delete, `mustPayFull`.
- **Health Check Probe (`test/integration/health.test.ts`)**.
- **Integration Tests Tahap 3 (`test/integration/store-batch.test.ts`)**:
  - RBAC store & batch (Owner tulis, semua user login baca).
  - Validasi `cutoffAt < storeEndsAt`, default `rateIdr = visaRate`.
  - Transisi status batch (`OPEN -> CLOSED`, lompatan tidak valid `409 INVALID_STATE_TRANSITION`, mundur butuh Owner + alasan).
  - Ubah kurs `PUT /batches/:id/rate` dan sanitasi field modal untuk Admin.
