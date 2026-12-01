import { describe, it } from "node:test";
import assert from "node:assert";
import { roundUpTo, multiplyAndRoundUp } from "../../src/utils/money.js";
import { calculateItemPricing, calculateUnitPriceIdr, calculateLineTotal } from "../../src/domain/pricing.js";
import { calculateOrderTotals, derivePaymentStatus } from "../../src/domain/orderTotals.js";
import { allocateBatchCost } from "../../src/domain/allocation.js";
import { calculateBatchProfit } from "../../src/domain/profit.js";
import { formatInvoiceCode } from "../../src/domain/invoice.js";
import { deriveOrderStatusFromItems, validateItemTransition } from "../../src/domain/stateMachine.js";
import { FEE_TYPES, ALLOCATE_BY, ITEM_STATUSES, ORDER_STATUSES } from "../../src/constants/index.js";

describe("Unit Tests: Tahap 4 (Domain Calculations & State Machine)", () => {
  describe("Money & Pricing (PRD §4)", () => {
    it("should round up to nearest Rp 100", () => {
      assert.strictEqual(roundUpTo(408750, 100), 408800);
      assert.strictEqual(roundUpTo(408800, 100), 408800);
      assert.strictEqual(roundUpTo(10001, 100), 10100);
      assert.strictEqual(multiplyAndRoundUp(25, 16350, 100), 408800);
    });

    it("should match exact PRD example: USD 25 x 16.350, fee 15.000, qty 2 -> Rp 847.600", () => {
      const res = calculateItemPricing({
        priceForeign: 25,
        rateIdr: 16350,
        roundingIdr: 100,
        feeType: FEE_TYPES.FIXED,
        feeValue: 15000,
        qty: 2,
      });
      assert.strictEqual(res.unitPriceIdr, 408800);
      assert.strictEqual(res.feeIdr, 15000);
      assert.strictEqual(res.lineTotal, 847600);
    });

    it("should calculate PERCENT fee and support CANCELLED item = 0", () => {
      const unitPrice = calculateUnitPriceIdr("10.50", 16000, 100); // 168000
      assert.strictEqual(unitPrice, 168000);

      const active = calculateItemPricing({
        priceForeign: "10.50",
        rateIdr: 16000,
        feeType: FEE_TYPES.PERCENT,
        feeValue: 10,
        qty: 2,
      });
      assert.strictEqual(active.feeIdr, 16800);
      assert.strictEqual(active.lineTotal, (168000 + 16800) * 2);

      assert.strictEqual(
        calculateLineTotal({ unitPriceIdr: 168000, feeIdr: 16800, qty: 2, status: ITEM_STATUSES.CANCELLED }),
        0
      );
    });
  });

  describe("Order Totals & Payment Status", () => {
    it("should derive UNPAID, PARTIAL, PAID, OVERPAID accurately", () => {
      assert.strictEqual(derivePaymentStatus(500000, 0), "UNPAID");
      assert.strictEqual(derivePaymentStatus(500000, 250000), "PARTIAL");
      assert.strictEqual(derivePaymentStatus(500000, 500000), "PAID");
      assert.strictEqual(derivePaymentStatus(500000, 600000), "OVERPAID");
    });

    it("should drop total when item is CANCELLED and mark OVERPAID if already paid more", () => {
      const totals = calculateOrderTotals({
        items: [
          { unitPriceIdr: 408800, feeIdr: 15000, qty: 1, status: ITEM_STATUSES.ORDERED },
          { unitPriceIdr: 408800, feeIdr: 15000, qty: 1, status: ITEM_STATUSES.CANCELLED },
        ],
        fees: [{ amountIdr: 20000, isBilled: true }, { amountIdr: 5000, isBilled: false }],
        discount: 10000,
        paidAmount: 500000,
      });
      assert.strictEqual(totals.itemsTotal, 423800);
      assert.strictEqual(totals.feesTotal, 20000);
      assert.strictEqual(totals.totalAmount, 433800);
      assert.strictEqual(totals.paymentStatus, "OVERPAID");
      assert.strictEqual(totals.remainingAmount, -66200);
    });
  });

  describe("Allocation (Largest Remainder, Kriteria 5)", () => {
    it("should allocate WEIGHT/VALUE/EQUAL so sum equals totalCostIdr exactly", () => {
      const targets = [
        { orderId: "o1", weightG: 300, valueIdr: 100000 },
        { orderId: "o2", weightG: 300, valueIdr: 200000 },
        { orderId: "o3", weightG: 400, valueIdr: 300000 },
      ];

      const byWeight = allocateBatchCost(100000, targets, ALLOCATE_BY.WEIGHT, 100);
      assert.strictEqual(byWeight.reduce((s, r) => s + r.amountIdr, 0), 100000);
      assert.strictEqual(byWeight[0].amountIdr, 30000);
      assert.strictEqual(byWeight[1].amountIdr, 30000);
      assert.strictEqual(byWeight[2].amountIdr, 40000);

      // Equal split of 100.000 across 3 orders in Rp 100 steps -> 33.400 + 33.300 + 33.300
      const byEqual = allocateBatchCost(100000, targets, ALLOCATE_BY.EQUAL, 100);
      assert.strictEqual(byEqual.reduce((s, r) => s + r.amountIdr, 0), 100000);
      assert.strictEqual(byEqual[0].amountIdr, 33400);
      assert.strictEqual(byEqual[1].amountIdr, 33300);
      assert.strictEqual(byEqual[2].amountIdr, 33300);
    });
  });

  describe("Profit & Invoice & State Machine", () => {
    it("should calculate batch profit and breakdown", () => {
      const profit = calculateBatchProfit({
        itemsSalesIdr: 817600,
        feeRevenueIdr: 30000,
        billedFeesIdr: 100000,
        discountTotalIdr: 0,
        actualCostForeign: 50,
        actualRateIdr: 16000,
        batchCostsIdr: 95000,
      });
      assert.strictEqual(profit.actualGoodsCostIdr, 800000);
      assert.strictEqual(profit.netProfitIdr, 52600);
      assert.strictEqual(profit.breakdown.fxSpreadIdr, 17600);
      assert.strictEqual(profit.breakdown.feeRevenueIdr, 30000);
      assert.strictEqual(profit.breakdown.feesBalanceIdr, 5000);
    });

    it("should format invoice code JO-{BATCH}-{SEQ4}", () => {
      assert.strictEqual(formatInvoiceCode("ihb-2611", 1), "JO-IHB-2611-0001");
      assert.strictEqual(formatInvoiceCode("IHB-2611", 42), "JO-IHB-2611-0042");
    });

    it("should derive order status automatically from item statuses (Kriteria 7)", () => {
      assert.strictEqual(
        deriveOrderStatusFromItems(ORDER_STATUSES.OPEN, [ITEM_STATUSES.ORDERED, ITEM_STATUSES.CANCELLED]),
        ORDER_STATUSES.PURCHASED
      );
      assert.strictEqual(
        deriveOrderStatusFromItems(ORDER_STATUSES.PURCHASED, [ITEM_STATUSES.ARRIVED, ITEM_STATUSES.CANCELLED]),
        ORDER_STATUSES.ARRIVED
      );
      assert.throws(() => validateItemTransition(ITEM_STATUSES.ARRIVED, ITEM_STATUSES.PENDING));
    });
  });
});
