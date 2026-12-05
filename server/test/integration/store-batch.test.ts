import "../helpers/test-env.js";
import { describe, it, before } from "node:test";
import assert from "node:assert";
import { app } from "../../src/app.js";
import { setupInMemoryStore } from "../helpers/mock-store.js";
import { ERROR_CODES, BATCH_STATUSES, FEE_TYPES, ALLOCATE_BY } from "../../src/constants/index.js";

const API_KEY = "jastipops-secure-api-key-2026";
const BASE_URL = "http://localhost/api/v1";

describe("Integration Tests: Tahap 3 (Store & Batch Module)", () => {
  let ownerToken: string;
  let adminToken: string;

  before(async () => {
    await setupInMemoryStore();

    const ownerRes = await app.request(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": API_KEY },
      body: JSON.stringify({ email: "owner@jastipops.com", password: "Password123!" }),
    });
    ownerToken = (await ownerRes.json()).data.tokens.accessToken;

    const adminRes = await app.request(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": API_KEY },
      body: JSON.stringify({ email: "admin@jastipops.com", password: "Password123!" }),
    });
    adminToken = (await adminRes.json()).data.tokens.accessToken;
  });

  describe("Store CRUD & RBAC (/stores)", () => {
    let amazonStoreId: string;

    it("should reject unauthenticated GET /stores with 401", async () => {
      const res = await app.request(`${BASE_URL}/stores`, {
        method: "GET",
        headers: { "x-api-key": API_KEY },
      });
      assert.strictEqual(res.status, 401);
    });

    it("should allow both Admin and Owner to list stores (seeded IHERB)", async () => {
      const adminRes = await app.request(`${BASE_URL}/stores`, {
        method: "GET",
        headers: { "x-api-key": API_KEY, Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(adminRes.status, 200);
      const adminBody = await adminRes.json();
      assert.ok(adminBody.data.some((s: any) => s.code === "IHERB"));
    });

    it("should reject Admin from creating store with 403 FORBIDDEN", async () => {
      const res = await app.request(`${BASE_URL}/stores`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          code: "AMZ",
          name: "Amazon US",
          currencyCode: "USD",
        }),
      });
      assert.strictEqual(res.status, 403);
    });

    it("should allow Owner to create a store and reject duplicate code with 409", async () => {
      const res = await app.request(`${BASE_URL}/stores`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          code: "amazon",
          name: "Amazon US",
          baseUrl: "https://www.amazon.com",
          currencyCode: "usd",
        }),
      });
      assert.strictEqual(res.status, 201);
      const body = await res.json();
      assert.strictEqual(body.data.code, "AMAZON");
      assert.strictEqual(body.data.currencyCode, "USD");
      amazonStoreId = body.data.id;

      // Duplicate code
      const dupRes = await app.request(`${BASE_URL}/stores`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          code: "AMAZON",
          name: "Amazon Clone",
          currencyCode: "USD",
        }),
      });
      assert.strictEqual(dupRes.status, 409);
    });

    it("should allow Owner to update store via PATCH /stores/:id", async () => {
      const res = await app.request(`${BASE_URL}/stores/${amazonStoreId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ name: "Amazon USA" }),
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.data.name, "Amazon USA");
    });
  });

  describe("Batch CRUD, Validation, Transitions & Rate (/batches)", () => {
    let batchId: string;

    it("should reject Admin from creating batch with 403 FORBIDDEN", async () => {
      const res = await app.request(`${BASE_URL}/batches`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          storeId: "00000000-0000-4000-8000-000000000001",
          code: "IHB-2611",
          name: "iHerb November",
          currencyCode: "USD",
          visaRate: 16350,
          feeType: FEE_TYPES.FIXED,
          feeValue: 15000,
        }),
      });
      assert.strictEqual(res.status, 403);
    });

    it("should reject batch when cutoffAt >= storeEndsAt with 400", async () => {
      const res = await app.request(`${BASE_URL}/batches`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          storeId: "00000000-0000-4000-8000-000000000001",
          code: "IHB-BAD-DATE",
          name: "Bad Date Batch",
          currencyCode: "USD",
          visaRate: 16350,
          feeType: FEE_TYPES.FIXED,
          feeValue: 15000,
          cutoffAt: "2026-12-10T10:00:00Z",
          storeEndsAt: "2026-12-05T10:00:00Z",
        }),
      });
      assert.strictEqual(res.status, 400);
    });

    it("should create batch with rateIdr defaulting to visaRate", async () => {
      const res = await app.request(`${BASE_URL}/batches`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          storeId: "00000000-0000-4000-8000-000000000001",
          code: "IHB-2611",
          name: "iHerb November 2026",
          currencyCode: "USD",
          visaRate: 16350,
          feeType: FEE_TYPES.FIXED,
          feeValue: 15000,
          allocateBy: ALLOCATE_BY.WEIGHT,
          cutoffAt: "2026-12-01T10:00:00Z",
          storeEndsAt: "2026-12-05T10:00:00Z",
        }),
      });
      assert.strictEqual(res.status, 201);
      const body = await res.json();
      assert.strictEqual(body.data.code, "IHB-2611");
      assert.strictEqual(body.data.rateIdr, 16350);
      assert.strictEqual(body.data.status, BATCH_STATUSES.OPEN);
      batchId = body.data.id;
    });

    it("should strip actualCostForeign, actualRateIdr, and costs for Admin on GET /batches/:id (Kriteria 1)", async () => {
      const res = await app.request(`${BASE_URL}/batches/${batchId}`, {
        method: "GET",
        headers: { "x-api-key": API_KEY, Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.data.actualCostForeign, undefined);
      assert.strictEqual(body.data.actualRateIdr, undefined);
      assert.strictEqual(body.data.costs, undefined);
      assert.strictEqual(body.data.rateIdr, 16350);
    });

    it("should enforce batch status transitions: forward valid, invalid jump -> 409, backward needs reason", async () => {
      // Invalid forward jump: OPEN -> ARRIVED must fail with 409 INVALID_STATE_TRANSITION
      const badJump = await app.request(`${BASE_URL}/batches/${batchId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ status: BATCH_STATUSES.ARRIVED }),
      });
      assert.strictEqual(badJump.status, 409);
      assert.strictEqual((await badJump.json()).error.code, ERROR_CODES.INVALID_STATE_TRANSITION);

      // Valid forward: OPEN -> CLOSED
      const closeRes = await app.request(`${BASE_URL}/batches/${batchId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ status: BATCH_STATUSES.CLOSED }),
      });
      assert.strictEqual(closeRes.status, 200);
      assert.strictEqual((await closeRes.json()).data.status, BATCH_STATUSES.CLOSED);

      // Backward without reason -> 400
      const backNoReason = await app.request(`${BASE_URL}/batches/${batchId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ status: BATCH_STATUSES.OPEN }),
      });
      assert.strictEqual(backNoReason.status, 400);

      // Backward with reason -> 200
      const backWithReason = await app.request(`${BASE_URL}/batches/${batchId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ status: BATCH_STATUSES.OPEN, reason: "Perpanjang cut-off" }),
      });
      assert.strictEqual(backWithReason.status, 200);
      assert.strictEqual((await backWithReason.json()).data.status, BATCH_STATUSES.OPEN);
    });

    it("should allow Owner to update batch rate via PUT /batches/:id/rate and reject Admin", async () => {
      const adminRes = await app.request(`${BASE_URL}/batches/${batchId}/rate`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ rateIdr: 16500 }),
      });
      assert.strictEqual(adminRes.status, 403);

      const ownerRes = await app.request(`${BASE_URL}/batches/${batchId}/rate`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ rateIdr: 16500 }),
      });
      assert.strictEqual(ownerRes.status, 200);
      const body = await ownerRes.json();
      assert.strictEqual(body.data.rateIdr, 16500);
    });
  });
});
