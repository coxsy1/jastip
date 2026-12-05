import "../helpers/test-env.js";
import { describe, it, before } from "node:test";
import assert from "node:assert";
import { app } from "../../src/app.js";
import { setupInMemoryStore } from "../helpers/mock-store.js";
import { ERROR_CODES, FEE_TYPES, ITEM_STATUSES, ORDER_STATUSES } from "../../src/constants/index.js";

const API_KEY = "jastipops-secure-api-key-2026";
const BASE_URL = "http://localhost/api/v1";

describe("Integration Tests: Tahap 5 (Order & Item Module)", () => {
  let ownerToken: string;
  let adminToken: string;
  let customerId: string;
  let openBatchId: string;
  let pastCutoffBatchId: string;
  let storeCtx: Awaited<ReturnType<typeof setupInMemoryStore>>;

  before(async () => {
    storeCtx = await setupInMemoryStore();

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

    // Create customer
    const custRes = await app.request(`${BASE_URL}/customers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: "Rina Wijaya",
        phoneWa: "081233445566",
        address: "Jl. Sudirman 10",
        city: "Jakarta",
      }),
    });
    customerId = (await custRes.json()).data.id;

    // Create open batch (cutoff in future)
    const batchRes = await app.request(`${BASE_URL}/batches`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        storeId: "00000000-0000-4000-8000-000000000001",
        code: "IHB2611",
        name: "iHerb Nov 2026",
        currencyCode: "USD",
        visaRate: 16350,
        feeType: FEE_TYPES.FIXED,
        feeValue: 15000,
        cutoffAt: new Date(Date.now() + 86400_000).toISOString(),
        storeEndsAt: new Date(Date.now() + 2 * 86400_000).toISOString(),
      }),
    });
    openBatchId = (await batchRes.json()).data.id;

    // Create batch with past cutoff
    const pastRes = await app.request(`${BASE_URL}/batches`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        storeId: "00000000-0000-4000-8000-000000000001",
        code: "IHBPAST",
        name: "iHerb Past Cutoff",
        currencyCode: "USD",
        visaRate: 16000,
        feeType: FEE_TYPES.FIXED,
        feeValue: 10000,
        cutoffAt: new Date(Date.now() - 3600_000).toISOString(),
        storeEndsAt: new Date(Date.now() + 86400_000).toISOString(),
      }),
    });
    pastCutoffBatchId = (await pastRes.json()).data.id;
  });

  describe("Order Creation, Invoice & Cutoff Rules (Kriteria 2 & 3)", () => {
    let orderId: string;
    let firstItemId: string;
    let secondItemId: string;

    it("should reject order after cutoffAt for Admin with 409 BATCH_CLOSED (Kriteria 3)", async () => {
      const res = await app.request(`${BASE_URL}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          batchId: pastCutoffBatchId,
          customerId,
          items: [{ name: "Vitamin C", qty: 1, priceForeign: 10 }],
        }),
      });
      assert.strictEqual(res.status, 409);
      assert.strictEqual((await res.json()).error.code, ERROR_CODES.BATCH_CLOSED);
    });

    it("should allow Owner to create order after cutoffAt with overrideCutoffReason", async () => {
      const res = await app.request(`${BASE_URL}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          batchId: pastCutoffBatchId,
          customerId,
          overrideCutoffReason: "Customer VIP susulan",
          items: [{ name: "Zinc", qty: 1, priceForeign: 10 }],
        }),
      });
      assert.strictEqual(res.status, 201);
      const body = await res.json();
      assert.strictEqual(body.data.invoiceCode, "JO-IHBPAST-0001");
    });

    it("should create order with atomic invoiceCode JO-{BATCH}-0001 and PRD pricing (USD 25 x 16350, fee 15000, qty 2 = 847600)", async () => {
      const res = await app.request(`${BASE_URL}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          batchId: openBatchId,
          customerId,
          items: [
            { name: "Omega 3", qty: 2, priceForeign: 25, weightG: 200 },
          ],
        }),
      });
      assert.strictEqual(res.status, 201);
      const body = await res.json();
      assert.strictEqual(body.data.invoiceCode, "JO-IHB2611-0001");
      assert.strictEqual(body.data.shipName, "Rina Wijaya");
      assert.strictEqual(body.data.shipPhone, "6281233445566");
      assert.ok(body.data.shipAddress.includes("Jl. Sudirman 10"));
      assert.strictEqual(body.data.itemsTotal, 847600);
      assert.strictEqual(body.data.totalAmount, 847600);
      assert.strictEqual(body.data.items[0].rateSnapshot, 16350);
      orderId = body.data.id;
      firstItemId = body.data.items[0].id;
    });

    it("should preserve old item rateSnapshot when batch rate changes (Kriteria 2)", async () => {
      await app.request(`${BASE_URL}/batches/${openBatchId}/rate`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ rateIdr: 17000 }),
      });

      const addRes = await app.request(`${BASE_URL}/orders/${orderId}/items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: "Magnesium",
          qty: 1,
          priceForeign: 10,
        }),
      });
      assert.strictEqual(addRes.status, 201);
      const body = await addRes.json();
      const omegaItem = body.data.items.find((i: any) => i.id === firstItemId);
      const magItem = body.data.items.find((i: any) => i.name === "Magnesium");
      secondItemId = magItem.id;

      assert.strictEqual(omegaItem.rateSnapshot, 16350);
      assert.strictEqual(omegaItem.unitPriceIdr, 408800);
      assert.strictEqual(magItem.rateSnapshot, 17000);
      assert.strictEqual(magItem.unitPriceIdr, 170000);
      // 847600 + (170000 + 15000) = 1032600
      assert.strictEqual(body.data.totalAmount, 1032600);
    });

    it("should generate WhatsApp summary text via GET /orders/:id/summary-text", async () => {
      const res = await app.request(`${BASE_URL}/orders/${orderId}/summary-text`, {
        method: "GET",
        headers: { "x-api-key": API_KEY, Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.ok(body.data.summaryText.includes("JO-IHB2611-0001"));
      assert.ok(body.data.summaryText.includes("Omega 3"));
    });

    it("should auto-derive order status PURCHASED & ARRIVED from item statuses, and set OVERPAID when item cancelled after payment (Kriteria 4 & 7)", async () => {
      // Simulate existing payment of 900.000 on the order
      const mockOrder = storeCtx.orders.get(orderId)!;
      mockOrder.paidAmount = 900000;

      // Mark item 1 ORDERED -> order stays OPEN because item 2 is PENDING
      await app.request(`${BASE_URL}/order-items/${firstItemId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: ITEM_STATUSES.ORDERED }),
      });

      // Cancel item 2 -> total drops to 847600 (< paid 900000 => OVERPAID!) and order becomes PURCHASED
      const cancelItemRes = await app.request(`${BASE_URL}/order-items/${secondItemId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: ITEM_STATUSES.CANCELLED }),
      });
      assert.strictEqual(cancelItemRes.status, 200);
      const afterCancel = await cancelItemRes.json();
      assert.strictEqual(afterCancel.data.totalAmount, 847600);
      assert.strictEqual(afterCancel.data.paymentStatus, "OVERPAID");
      assert.strictEqual(afterCancel.data.status, ORDER_STATUSES.PURCHASED);

      // Mark item 1 ARRIVED -> order automatically becomes ARRIVED
      const arrivedRes = await app.request(`${BASE_URL}/order-items/${firstItemId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: ITEM_STATUSES.ARRIVED }),
      });
      assert.strictEqual(arrivedRes.status, 200);
      assert.strictEqual((await arrivedRes.json()).data.status, ORDER_STATUSES.ARRIVED);
    });

    it("should aggregate customer orders via GET /customers/:id/orders", async () => {
      const res = await app.request(`${BASE_URL}/customers/${customerId}/orders`, {
        method: "GET",
        headers: { "x-api-key": API_KEY, Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.data.orders.length, 2);
      assert.ok(body.data.totalSpent > 0);
    });
  });
});
