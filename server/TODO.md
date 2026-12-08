# ROADMAP JASTIPOPS (selaras PRD v2, multi-website)

> `[x]` selesai · `[ ]` belum / stub · `[!]` sudah ada, **wajib direvisi**.

**Aturan tiap modul:** skema Prisma + migrasi → fungsi murni + unit test → repository → service → validator Zod → controller → route (`authenticate` + `authorize`) → test integrasi (401/403 per role).
**Selesai bila:** test RBAC hijau, respons disaring per role, error pakai `AppError`, `typecheck` + `test` lolos CI.
**Konvensi:** PK UUID; rupiah `Int`; mata uang asing `Decimal(18,4)`; waktu UTC; soft delete `deletedAt` (customer, order).

---

## TAHAP 0: Fondasi
- [x] Hono + Node 20 + TS, `ApiResponse`, config YAML/.env + Zod, `x-api-key`, `GET /health`, Prisma 7 + adapter-pg, seed idempoten
- [x] `/health`: ping DB (`SELECT 1`), respons `ok/degraded`
- [x] Enum `Role` jadi `OWNER, ADMIN` saja (hapus `WAREHOUSE`/`SHOPPER`; seed ikut diubah)
- [x] `AppError` + kode error (`VALIDATION_ERROR, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, DUPLICATE_PHONE, BATCH_CLOSED, INVALID_STATE_TRANSITION, PAYMENT_ALREADY_VOID, RECAP_LOCKED, PASSWORD_CHANGE_REQUIRED, RATE_LIMITED`) + `onError` global (Zod, Prisma P2002→409 / P2025→404 / P2023→400, 500 tanpa stack)
- [x] `secureHeaders`, CORS whitelist, logger Hono
- [x] Util: `pagination.ts`, `audit.ts`, `rateLimiter.ts`, `money.ts` (`roundUpTo` presisi BigInt tanpa float drift)
- [x] `sanitizeForRole`: buang `actualCostForeign, actualRateIdr, costs, profit` untuk non-Owner
- [x] Test harness in-memory (`tsx --test`) + `.env.example`
- [x] `x-api-key` validasi `timingSafeEqual`
- [ ] Logger Pino (redaksi password/token) — saat ini pakai Hono logger bawaan
- [ ] Vitest + DB uji, `docker-compose.yml`, CI (typecheck + test)

## TAHAP 1: Auth & User
- [x] Login, refresh, logout, `me`, `authenticate`, `authorize`, util password & JWT
- [x] **Tutup `POST /auth/register` publik** (403; akun hanya dibuat Owner lewat `/users`)
- [x] Login: hash dummy bila email tak ada, pesan generik, set `lastLoginAt`, kembalikan `mustChangePassword`
- [x] Rate limit login 5 gagal / 15 menit per IP+email → `429`
- [x] Refresh token → tabel `refresh_tokens` (hash, `expiresAt`, `revokedAt`), rotasi tiap pakai, reuse terdeteksi = revoke semua
- [x] `authenticate`: cek `isActive` ke DB tiap request; `mustChangePassword` hanya boleh akses `me`, `me/password`, `logout`
- [x] Kebijakan password (min 8, huruf + angka); `authService.changePassword` + `PATCH /auth/me/password` (revoke semua refresh token)
- [x] User (Owner): repo list/get/update; `createUser` (password acak tampil sekali), `updateUser`, `toggleStatus`, `resetPassword`; aturan **Owner terakhir terlindungi**
- [x] Route `GET, POST /users`, `PATCH /users/:id`, `PATCH /users/:id/status`, `POST /users/:id/reset-password`
- [x] Audit: ubah role, status, reset password
- [x] Migrasi: `mustChangePassword`, `lastLoginAt`, hapus `users.refresh_token` (`20261130000000_v2_sync_tahap_3`)
- [x] Test: login/refresh/revoke, register ditutup, nonaktif ditolak, Admin → 403 di `/users`
- [ ] Refresh token kirim via cookie `httpOnly` (saat ini via JSON body)

## TAHAP 2: Customer
- [x] Skema `Customer`: `name, phoneWa (unik), address, city, postalCode, notes, mustPayFull, deletedAt`; indeks `name`
- [x] `utils/phone.ts`: `0812…`/`+62812…`/`62812…` → `62812…`
- [x] Validator + repo + service: cari `q` (nama/WA, `contains` insensitive), "tambah cepat" nama+WA, duplikat → `409 DUPLICATE_PHONE`, soft delete
- [x] Route (Owner, Admin): `GET, POST /customers`, `GET, PATCH, DELETE /customers/:id`, `GET /customers/:id/orders` (stub, aktif setelah Tahap 5)
- [x] Test: normalisasi, duplikat, soft delete, pencarian, `mustPayFull`

## TAHAP 3: Store & Batch
- [x] Skema `Store` (`code` unik, `name`, `baseUrl`, `currencyCode`, `isActive`); seed `IHERB`
- [x] Skema `Batch`: `storeId, code, name, currencyCode, visaRate, visaRateDate, rateIdr, feeType (FIXED/PERCENT), feeValue, roundingIdr (100), minPaidPercent (50), allocateBy (WEIGHT/VALUE/EQUAL), cutoffAt, storeEndsAt, status, storeOrderNo, actualCostForeign, actualRateIdr, invoiceSeq`
- [x] Skema `BatchCost` (`batchId, type, amountIdr, note`)
- [x] Migrasi DB untuk Role v2, Customer `mustPayFull`, Store, Batch, BatchCost (`20261130000000_v2_sync_tahap_3`)
- [x] Validasi: `cutoffAt < storeEndsAt` (termasuk partial update), kurs > 0, `rateIdr` default = `visaRate`
- [x] Status batch `OPEN → CLOSED → ORDERED → ARRIVED → DONE | CANCELLED` lewat peta transisi (409 `INVALID_STATE_TRANSITION` bila tidak valid; mundur hanya Owner + alasan)
- [x] `PUT /batches/:id/rate`: ubah kurs hanya memengaruhi item baru; tulis audit
- [x] Route: `GET /stores`, `GET /batches(/:id)` (semua login); `POST, PATCH` store/batch, `PATCH /batches/:id/status`, `PUT /batches/:id/rate` (Owner)
- [x] Test integrasi (`test/integration/store-batch.test.ts`): RBAC, validasi tanggal, transisi status, ubah kurs, sanitasi Admin *(menunggu dijalankan di lingkungan dengan Node.js + `npm install`)*

## TAHAP 4: Fungsi Hitung (murni, tanpa DB, test dulu)
- [x] `pricing.ts`: `unitPriceIdr = ceil(priceForeign × rate, rounding)`, `unitFee` (FIXED/PERCENT), `lineTotal` (item `CANCELLED` = 0)
- [x] `orderTotals.ts`: total item + biaya − diskon, sisa, `derivePaymentStatus` (UNPAID/PARTIAL/PAID/OVERPAID)
- [x] `allocation.ts`: bagi biaya proporsional metode **sisa terbesar** (Σ = total persis) untuk bobot WEIGHT/VALUE/EQUAL; kelipatan Rp 100 per order
- [x] `profit.ts`: profit batch = tagihan − (`actualCostForeign × actualRateIdr`) − Σ biaya batch; rincian fee / selisih kurs / sisa biaya
- [x] `stateMachine.ts` (batch, order, item) dan `invoice.ts` (`JO-{KODEBATCH}-{URUT4}`)
- [x] Test unit (`test/unit/domain.test.ts`): contoh PRD (USD 25 × 16.350, fee 15.000, qty 2 → Rp 847.600) + skenario pembulatan, batal, bagi biaya *(menunggu dijalankan di lingkungan dengan Node.js)*

## TAHAP 5: Order & Item  → *Rilis A dimulai di sini*
- [x] Skema `Order` + `OrderItem` + `OrderFee` + migrasi `20261130010000_tahap_5_orders_items`; enum `OrderStatus`, `ItemStatus`, `PaymentStatus`, `OrderFeeType`; indeks `orders(batchId,status)`, `orders(customerId)`, `order_items(orderId)`
- [x] Invoice atomik: `UPDATE batches SET invoice_seq = invoice_seq + 1 RETURNING` dalam transaksi
- [x] Buat order: batch harus `OPEN` dan sebelum `cutoffAt` (`BATCH_CLOSED`; Owner boleh dengan alasan); salin alamat customer sebagai snapshot
- [x] Tambah item: snapshot `rateSnapshot`, hitung `unitPriceIdr` + `feeIdr`; hitung ulang total order dalam satu transaksi
- [x] Ubah/hapus item hanya saat batch belum `ORDERED`; selebihnya Owner + reason + audit
- [x] Status order otomatis dari item: semua aktif `ORDERED` → `PURCHASED`; semua aktif `ARRIVED` → `ARRIVED`
- [x] Batal order wajib alasan; item `CANCELLED` → total turun, kelebihan bayar → `OVERPAID`
- [x] Teks ringkasan WA: `GET /orders/:id/summary-text` + agregasi `GET /customers/:id/orders`
- [x] Route (Owner, Admin): `GET, POST /orders`, `GET, PATCH /orders/:id`, `POST /orders/:id/cancel`, `POST /orders/:id/items`, `PATCH, DELETE /order-items/:id`, `PATCH /order-items/:id/status`
- [x] Test integrasi (`test/integration/order.test.ts`): kriteria 2, 3, 4, 7; respons Admin tanpa field modal *(menunggu dijalankan di lingkungan dengan Node.js)*

## TAHAP 6: Pembayaran
- [ ] Skema `Payment` (`amount Int > 0`, `type DP/PELUNASAN/REFUND`, `method`, `paidAt`, `proofUrl`, `isVoid`, `voidReason`); `paidAmount`/`paymentStatus` order = turunan, dihitung ulang tiap perubahan
- [ ] Satu transaksi: insert payment + hitung ulang order
- [ ] Tanpa edit/hapus; koreksi lewat `POST /payments/:id/void` (alasan wajib, tidak boleh dua kali) + audit
- [ ] Pencatatan `REFUND` tanpa mengubah DP lama
- [ ] Route (Owner, Admin): `GET, POST /orders/:id/payments`, `POST /payments/:id/void`
- [ ] (P1) Upload bukti ke Supabase bucket privat: ≤ 5 MB, jpg/png/webp, cek magic-byte, signed URL 5 menit
- [ ] Test: kriteria 6, OVERPAID, void ganda ditolak

> **Rilis A siap dipakai di batch nyata** (catat order + bayar). Tahap berikut bisa menyusul selama barang dalam perjalanan.

## TAHAP 7: Pembelian
- [ ] `GET /batches/:id/purchase-list`: gabung item aktif per nama/URL (qty, subtotal asing, total berat), hanya order yang dibayar ≥ `minPaidPercent` (customer `mustPayFull` = 100%)
- [ ] Daftar tindak lanjut: order belum cukup bayar (Owner: override dengan alasan, tunda, atau batalkan)
- [ ] `POST /batches/:id/mark-ordered` (Owner): simpan `storeOrderNo`, `actualCostForeign`, `actualRateIdr`; batch → `ORDERED`; item layak → `ORDERED`
- [ ] Ekspor teks daftar beli
- [ ] Test: syarat bayar, item tak layak tidak ikut

## TAHAP 8: Penerimaan & Rekap
- [ ] Tandai item `ARRIVED` / `CANCELLED` (hilang/kosong); batch `ARRIVED` otomatis saat semua item aktif tiba
- [ ] `GET, POST /batches/:id/costs` (Owner): biaya bersama (kirim, forwarder, bea, lain)
- [ ] `POST /batches/:id/recap/generate`: bagi biaya ke order sesuai `allocateBy`, buat `order_fees`; cek **Σ dibagi = total biaya** (kriteria 5)
- [ ] `PATCH /orders/:id/fees` (Owner): sesuaikan baris biaya + alasan; `POST /orders/:id/invoice/issue` mengunci rekap (`invoiceIssuedAt`)
- [ ] Teks rekap WA; `GET /batches/:id/recap`
- [ ] `PATCH /orders/:id/shipping` (Owner, Admin): kurir, ongkir lokal, resi; `SHIPPED` hanya bila lunas (Owner boleh override); `DONE` manual; batch `DONE` otomatis bila semua order `DONE/CANCELLED`
- [ ] Test: rekonsiliasi, rekap terkunci

## TAHAP 9: Dashboard & Audit
- [ ] `GET /dashboard/batches/:id`: omzet, jumlah order, belum lunas, progres barang; **modal & profit hanya Owner**
- [ ] Tabel `AuditLog` ringan + `GET /audit-logs` (Owner); pastikan ubah kurs, void, role/status user tercatat
- [ ] Uji lintas modul: matriks `endpoint × role` (401/403) + scan respons Admin dari field terlarang

## TAHAP 10: Web UI (React + Vite + Tailwind + shadcn/ui + TanStack Query)
- [ ] Setup, API client, auth (access token di memori + refresh cookie), guard per role
- [ ] Layar: customer, store & batch (input kurs Visa + tanggal), form order cepat (total IDR real-time), pembayaran, daftar beli, biaya & rekap, dashboard
- [ ] Hitung mundur cut-off; konfirmasi untuk aksi tak terbalik (void, terbitkan rekap, mark ordered)

## TAHAP 11: Deploy
- [ ] Sentry, backup harian + uji restore, CI/CD (migrasi + Docker), HTTPS, env produksi aman
- [ ] UAT satu batch nyata: total tagihan sama dengan hitungan manual

---

## HARDENING ARSITEKTUR & KEAMANAN (Hasil Audit — Bottom-Up)

> Rencana refactoring bertahap (maks. 1 iterasi per PR/modul, wajib lolos `tsc --noEmit` + test suite, tanpa mengubah kontrak JSON/URL).

### Iterasi 1: Config, Env & Error Class
- [x] `src/config/index.ts`: validasi Zod untuk `REDIS_URL`, `SENTRY_DSN`, `TRUST_PROXY`, `DB_POOL_MAX`, serta larang `CORS_ORIGIN="*"` saat `credentials: true` di production
- [x] `src/utils/jwt.ts`, `src/utils/password.ts`, `src/db/client.ts`: hapus pembacaan `process.env` langsung dan fallback secret hardcoded; wajib baca dari `config`
- [x] `src/utils/error.ts`: tambah properti `isOperational: boolean` pada `AppError`

### Iterasi 2: Observability (Pino Logger, Request ID & Sentry)
- [x] `src/utils/logger.ts`: setup Pino JSON logger dengan redaksi field sensitif (`password`, `token`, `refreshToken`, `authorization`, `x-api-key`, `phoneWa`)
- [x] `src/middlewares/request-id.middleware.ts`: sisipkan `X-Request-ID` / Correlation ID di tiap request & log
- [x] `src/app.ts`, `src/index.ts`, `src/config/index.ts`, `src/utils/audit.ts`: ganti seluruh `console.log`/`console.error` dan `hono/logger` ke Pino logger; integrasikan Sentry (`src/utils/sentry.ts`) untuk error `500` non-operasional

### Refactor Auth Module (Separation of Concerns — Hono + TS)
- [x] **Types (`src/types/context.ts`)**: definisikan `Variables` (`userId`, `clientMeta: { ip, userAgent }`, `requestId`, `logger`, `email`, `role`, `mustChangePassword`) dan `AppEnv`
- [x] **Middleware (`src/middlewares/client-meta.middleware.ts`)**: pindahkan `getClientMeta` dari `auth.controller.ts` ke middleware dengan IP aman (`TRUST_PROXY` + `getConnInfo`) & `user-agent`, lalu `c.set("clientMeta", meta)`
- [x] **Global Error Handler (`src/middlewares/error.middleware.ts` & `src/app.ts`)**: pusatkan `AppError`, `Retry-After` pada `429`, Zod, Prisma error, & fallback `500` di `app.onError`; hapus seluruh blok `try-catch` di `auth.controller.ts`
- [x] **Validator (`src/validators/auth.schema.ts`)**: tambah schema Zod `logoutSchema` & `refreshTokenSchema` (hapus parsing manual `c.req.json()`) dan export inferred types untuk mengganti `any` & `as never`
- [x] **Service (`src/services/auth.service.ts`)**: pindahkan `loginRateLimiter` (`isBlocked`, `reset`, `recordFailure`) ke `authService.login()`; `recordFailure` HANYA dipanggil pada error kredensial (`401`), bukan error `500` DB/server
- [x] **Controller (`src/controllers/auth.controller.ts`)**: ubah semua method menjadi arrow function, ambil `clientMeta` via `c.get("clientMeta")`, hanya routing request → service → `JsonResponse`

### Iterasi 3: Database Pool, Redis & Graceful Shutdown
- [ ] `src/db/client.ts`: konfigurasi `pg.Pool` eksplisit (`max`, `idleTimeoutMillis`, `connectionTimeoutMillis`), query timeout, retry transient (*exponential backoff + jitter*), dan fungsi `disconnect`
- [ ] `src/lib/redis.ts`: setup Redis client dengan timeout & clean disconnect (untuk rate-limiter, cache, dan idempotency)
- [ ] `src/index.ts`: handle `SIGTERM` dan `SIGINT` (stop terima request baru, draining request aktif, lalu tutup pool DB & Redis)
- [ ] `src/routes/index.ts`: pisahkan `/health` (liveness) dan `/ready` (readiness cek koneksi DB & Redis)

### Iterasi 4: Security & Rate Limiting Middlewares
- [ ] `src/utils/client-ip.ts`: implementasi ekstraksi IP aman berbasis `TRUST_PROXY` (hindari spoofing `x-forwarded-for`)
- [ ] `src/utils/rate-limiter.ts`: ganti `InMemoryRateLimiter` (`Map`) dengan `RedisRateLimiter` (stateless multi-instance) + antarmuka agar mudah di-mock saat test
- [ ] `src/middlewares/rate-limit.middleware.ts`: tambah Layer-1 IP rate limit (anti-DDoS/spam) dan pastikan seluruh respons `429` mengirim header `Retry-After`
- [ ] `src/middlewares/idempotency.middleware.ts`: dukung `Idempotency-Key` berbasis Redis pada mutasi kritis (`POST /orders`, `POST /orders/:id/cancel`) + header `Cache-Control`/`ETag` pada endpoint baca/publik

### Iterasi 5: Strict Input Validation & Eliminasi `any` di Validators/Routes
- [ ] `src/validators/common.validator.ts`: tambah `uuidParamSchema` dan `paginationQuerySchema`
- [ ] Semua routes & query endpoints (`/users`, `/customers`, `/stores`, `/batches`, `/orders`, `/order-items`): validasi `:id` UUID dan seluruh query params lewat Zod di boundary
- [ ] `src/validators/customer.validator.ts`: ganti `catch (err: any)` menjadi `catch (err: unknown)`

### Iterasi 6: Repositories (Strict TypeScript, DI, N+1 & RLS)
- [ ] Semua `src/repositories/*.ts`: hapus seluruh `where: any`, `updateData: any`, dan `as unknown as X`; gunakan tipe `Prisma.*WhereInput` / `*UpdateInput` eksplisit
- [ ] Suntikkan `PrismaClient` lewat constructor (DI) pada setiap repository agar tidak bergantung langsung pada singleton global
- [ ] Terapkan konteks RLS PostgreSQL (`SET LOCAL app.current_user_id` / `role`) di transaksi + migrasi kebijakan RLS untuk tabel sensitif (`orders`, `customers`, `audit_logs`)
- [ ] Optimalkan `orderRepository.findMany` agar list endpoint tidak over-fetching relasi berat (`items`/`fees` hanya bila diperlukan)

### Iterasi 7: Services (DI, Domain Rate Limit, Caching & Ownership)
- [ ] Semua `src/services/*.ts`: refactor ke Dependency Injection (terima repository, cache, dan rate limiter via constructor) dan hapus `as any` (`customer.service.ts`)
- [ ] `src/services/auth.service.ts`: pindahkan domain login rate-limiter (`IP + email`) dari `AuthController` ke `AuthService`; pastikan hanya kegagalan kredensial/autentikasi yang dihitung (bukan error `500` server) dan kembalikan `retryAfterSec`
- [ ] `src/services/store.service.ts` & `src/services/batch.service.ts`: tambah Redis caching + invalidation saat mutasi (`create`/`update`/`status`/`rate`)

### Iterasi 8: Controllers, Centralized Error Handling & OpenAPI Sync
- [ ] Semua `src/controllers/*.ts`: hapus blok `try/catch` yang membocorkan `err.message` pada `500` atau melewati `app.onError`; biarkan error mengalir ke global error middleware (`app.onError`)
- [ ] Hapus seluruh `as never` dan `as any` di controller; gunakan tipe hasil `zValidator` yang ketat dan hilangkan parsing manual `c.req.json()` (`authController.logout`/`refreshToken`, `userController.resetPassword`, `orderController.deleteItem`)
- [ ] Sinkronkan spesifikasi OpenAPI/Swagger dari skema Zod (`@hono/zod-openapi` / endpoint docs) dan bersihkan stub v1.1 di `src/routes/client.routes.ts` (`/campaigns/active`, `/deals`)

### Iterasi 9: Automated Testing (DI Mock & Hardening Coverage)
- [ ] `test/helpers/mock-store.ts`: refactor agar menyuntikkan mock dependencies via constructor DI (tanpa monkey-patching singleton)
- [ ] Tambah unit test & integration test untuk: validasi `:id` UUID (`400`), Layer-1 IP rate-limit & `Retry-After` header (`429`), domain login rate-limit tidak menghitung error `500`, `X-Request-ID`, `/ready`, `Idempotency-Key`, serta error `500` aman tanpa bocor internal details

---

## CHANGE LOG
**v3 (sinkron PRD v2 — implementasi s.d. Tahap 3)**
- **Role disederhanakan:** hapus `WAREHOUSE` / `SHOPPER` dari enum, seed, constants, validator, middleware, sanitizer.
- **Customer:** tambah field `mustPayFull` (PRD §3 syarat beli).
- **Store & Batch:** model baru + repository + service + validator + controller + route lengkap.
- **Sanitizer:** update field restricted sesuai PRD v2 (`actualCostForeign`, `actualRateIdr`, `costs`, `profit`).
- **ERROR_CODES:** hapus kode lama (`CAMPAIGN_CLOSED`, `DEAL_*`, `DP_REQUIRED`, `PURCHASE_LIST_FROZEN`); tambah `BATCH_CLOSED`.
- **Seed:** hapus Warehouse user, tambah seed Store IHERB.

**v2 (sinkron PRD v2)**
- **Dibuang:** Deal/Produk master, Broadcast, planner kuota, PO & shipment terpisah, role Gudang, job scheduler, idempotency key, pg_trgm, optimistic lock, audit penuh.
- **Ditambah:** `Store` + `Batch` (multi-website, banyak batch per website), kurs Visa (`visaRate` + `rateIdr` + snapshot per item), `order_fees` + `batch_costs` dengan pembagian per berat/nilai/rata.
- **Keamanan:** registrasi publik ditutup, refresh token rotasi, cek `isActive` tiap request, rate limit login, filter field modal di server.
026-11-17
- Implementasi selesai: Tahap 0 (fondasi), Tahap 1.1 (register), 1.2 (login), 1.3 (refresh/logout), 1.4 (auth middleware + profile), 1.5 (authorize RBAC).
- Fix: enum `USER_ROLES.STAFF` → `SHOPPER` sinkron schema Prisma; fix `rootDir` tsconfig; fix Prisma 7 driver adapter required.
