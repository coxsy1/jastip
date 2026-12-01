import { userRepository, type UserEntity } from "../../src/repositories/user.repository.js";
import { refreshTokenRepository, type RefreshTokenEntity } from "../../src/repositories/refresh-token.repository.js";
import { customerRepository, type CustomerEntity } from "../../src/repositories/customer.repository.js";
import { storeRepository, type StoreEntity } from "../../src/repositories/store.repository.js";
import { batchRepository, type BatchEntity } from "../../src/repositories/batch.repository.js";
import {
  orderRepository,
  type OrderEntity,
  type OrderItemEntity,
} from "../../src/repositories/order.repository.js";
import { calculateOrderTotals } from "../../src/domain/orderTotals.js";
import { deriveOrderStatusFromItems } from "../../src/domain/stateMachine.js";
import { formatInvoiceCode } from "../../src/domain/invoice.js";
import { hashPassword } from "../../src/utils/password.js";
import { USER_ROLES, CUSTOMER_TAGS, type ItemStatus, type OrderStatus } from "../../src/constants/index.js";

export async function setupInMemoryStore() {
  const users: Map<string, UserEntity> = new Map();
  const refreshTokens: Map<string, RefreshTokenEntity> = new Map();
  const customers: Map<string, CustomerEntity> = new Map();
  const stores: Map<string, StoreEntity> = new Map();
  const batches: Map<string, BatchEntity> = new Map();
  const orders: Map<string, OrderEntity> = new Map();
  const orderItems: Map<string, OrderItemEntity> = new Map();

  // Seed default accounts in memory (PRD v2: OWNER & ADMIN only)
  const defaultPassword = await hashPassword("Password123!");

  const owner: UserEntity = {
    id: "user-owner-001",
    email: "owner@jastipops.com",
    name: "Owner JastipOps",
    password: defaultPassword,
    role: USER_ROLES.OWNER,
    isActive: true,
    mustChangePassword: false,
    lastLoginAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const admin: UserEntity = {
    id: "user-admin-001",
    email: "admin@jastipops.com",
    name: "Admin JastipOps",
    password: defaultPassword,
    role: USER_ROLES.ADMIN,
    isActive: true,
    mustChangePassword: false,
    lastLoginAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  users.set(owner.id, owner);
  users.set(admin.id, admin);

  // Seed default store IHERB
  const iherb: StoreEntity = {
    id: "store-iherb-001",
    code: "IHERB",
    name: "iHerb",
    baseUrl: "https://www.iherb.com",
    currencyCode: "USD",
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  stores.set(iherb.id, iherb);

  // 1. Mock UserRepository methods
  userRepository.findByEmail = async (email: string) => {
    for (const u of users.values()) {
      if (u.email.toLowerCase() === email.toLowerCase()) {
        return { ...u };
      }
    }
    return null;
  };

  userRepository.findById = async (id: string) => {
    const u = users.get(id);
    return u ? { ...u } : null;
  };

  userRepository.create = async (data) => {
    const id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newUser: UserEntity = {
      id,
      email: data.email,
      name: data.name,
      password: data.password,
      role: (data.role ?? USER_ROLES.ADMIN) as any,
      isActive: true,
      mustChangePassword: data.mustChangePassword ?? false,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    users.set(id, newUser);
    return { ...newUser };
  };

  userRepository.update = async (id, data) => {
    const u = users.get(id);
    if (!u) throw new Error("User not found");
    const updated: UserEntity = {
      ...u,
      ...(data.name && { name: data.name }),
      ...(data.email && { email: data.email }),
      ...(data.role && { role: data.role as any }),
      ...(typeof data.isActive === "boolean" && { isActive: data.isActive }),
      ...(typeof data.mustChangePassword === "boolean" && { mustChangePassword: data.mustChangePassword }),
      ...(data.password && { password: data.password }),
      updatedAt: new Date(),
    };
    users.set(id, updated);
    return { ...updated };
  };

  userRepository.updateLastLogin = async (userId: string) => {
    const u = users.get(userId);
    if (u) {
      u.lastLoginAt = new Date();
    }
  };

  userRepository.updatePassword = async (userId: string, passwordHash: string, mustChangePassword = false) => {
    const u = users.get(userId);
    if (u) {
      u.password = passwordHash;
      u.mustChangePassword = mustChangePassword;
    }
  };

  userRepository.countActiveOwners = async () => {
    let count = 0;
    for (const u of users.values()) {
      if (u.role === USER_ROLES.OWNER && u.isActive) {
        count++;
      }
    }
    return count;
  };

  userRepository.findMany = async (filter) => {
    let list = Array.from(users.values());
    if (filter.q) {
      const q = filter.q.toLowerCase();
      list = list.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
    }
    if (filter.role) {
      list = list.filter((u) => u.role === filter.role);
    }
    if (typeof filter.isActive === "boolean") {
      list = list.filter((u) => u.isActive === filter.isActive);
    }
    const total = list.length;
    const page = filter.page || 1;
    const limit = filter.limit || 20;
    const skip = (page - 1) * limit;
    return { users: list.slice(skip, skip + limit), total };
  };

  // 2. Mock RefreshTokenRepository
  refreshTokenRepository.create = async (input) => {
    const id = `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const tokenHash = refreshTokenRepository.hashToken(input.token);
    const entity: RefreshTokenEntity = {
      id,
      userId: input.userId,
      tokenHash,
      expiresAt: input.expiresAt,
      revokedAt: null,
      userAgent: input.userAgent ?? null,
      ip: input.ip ?? null,
      createdAt: new Date(),
    };
    refreshTokens.set(tokenHash, entity);
    return { ...entity };
  };

  refreshTokenRepository.findByToken = async (token) => {
    const tokenHash = refreshTokenRepository.hashToken(token);
    const rt = refreshTokens.get(tokenHash);
    return rt ? { ...rt } : null;
  };

  refreshTokenRepository.revokeToken = async (id) => {
    for (const rt of refreshTokens.values()) {
      if (rt.id === id) {
        rt.revokedAt = new Date();
      }
    }
  };

  refreshTokenRepository.revokeAllUserTokens = async (userId) => {
    for (const rt of refreshTokens.values()) {
      if (rt.userId === userId) {
        rt.revokedAt = new Date();
      }
    }
  };

  // 3. Mock CustomerRepository
  customerRepository.findById = async (id: string, includeDeleted = false) => {
    const c = customers.get(id);
    if (!c) return null;
    if (!includeDeleted && c.deletedAt !== null) return null;
    return { ...c };
  };

  customerRepository.findByPhoneWa = async (phoneWa: string, includeDeleted = false) => {
    for (const c of customers.values()) {
      if (c.phoneWa === phoneWa) {
        if (!includeDeleted && c.deletedAt !== null) return null;
        return { ...c };
      }
    }
    return null;
  };

  customerRepository.findMany = async (filter) => {
    let list = Array.from(customers.values());
    if (!filter.includeDeleted) {
      list = list.filter((c) => c.deletedAt === null);
    }
    if (filter.tag) {
      list = list.filter((c) => c.tag === filter.tag);
    }
    if (typeof filter.waOptIn === "boolean") {
      list = list.filter((c) => c.waOptIn === filter.waOptIn);
    }
    if (filter.q) {
      const q = filter.q.toLowerCase();
      list = list.filter((c) => c.name.toLowerCase().includes(q) || c.phoneWa.includes(q));
    }
    const total = list.length;
    const page = filter.page || 1;
    const limit = filter.limit || 20;
    const skip = (page - 1) * limit;
    return { customers: list.slice(skip, skip + limit), total };
  };

  customerRepository.create = async (data) => {
    const id = `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newCust: CustomerEntity = {
      id,
      name: data.name,
      phoneWa: data.phoneWa,
      socialMedia: data.socialMedia ?? null,
      address: data.address ?? null,
      city: data.city ?? null,
      province: data.province ?? null,
      postalCode: data.postalCode ?? null,
      recipientName: data.recipientName ?? null,
      tag: (data.tag ?? CUSTOMER_TAGS.REGULAR) as any,
      mustPayFull: data.mustPayFull ?? false,
      waOptIn: data.waOptIn ?? true,
      waOptInAt: data.waOptIn !== false ? new Date() : null,
      notes: data.notes ?? null,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    customers.set(id, newCust);
    return { ...newCust };
  };

  customerRepository.update = async (id, data) => {
    const c = customers.get(id);
    if (!c) throw new Error("Customer not found");
    const updated: CustomerEntity = {
      ...c,
      ...(data.name && { name: data.name }),
      ...(data.phoneWa && { phoneWa: data.phoneWa }),
      ...(data.socialMedia !== undefined && { socialMedia: data.socialMedia }),
      ...(data.address !== undefined && { address: data.address }),
      ...(data.city !== undefined && { city: data.city }),
      ...(data.province !== undefined && { province: data.province }),
      ...(data.postalCode !== undefined && { postalCode: data.postalCode }),
      ...(data.recipientName !== undefined && { recipientName: data.recipientName }),
      ...(data.tag && { tag: data.tag as any }),
      ...(typeof data.mustPayFull === "boolean" && { mustPayFull: data.mustPayFull }),
      ...(typeof data.waOptIn === "boolean" && { waOptIn: data.waOptIn }),
      ...(data.notes !== undefined && { notes: data.notes }),
      updatedAt: new Date(),
    };
    customers.set(id, updated);
    return { ...updated };
  };

  customerRepository.softDelete = async (id: string) => {
    const c = customers.get(id);
    if (c) {
      c.deletedAt = new Date();
    }
  };

  // 4. Mock StoreRepository
  storeRepository.findById = async (id: string) => {
    const s = stores.get(id);
    return s ? { ...s } : null;
  };

  storeRepository.findByCode = async (code: string) => {
    for (const s of stores.values()) {
      if (s.code === code) return { ...s };
    }
    return null;
  };

  storeRepository.findMany = async (filter) => {
    let list = Array.from(stores.values());
    if (typeof filter.isActive === "boolean") {
      list = list.filter((s) => s.isActive === filter.isActive);
    }
    const total = list.length;
    const page = filter.page || 1;
    const limit = filter.limit || 20;
    const skip = (page - 1) * limit;
    return { stores: list.slice(skip, skip + limit), total };
  };

  storeRepository.create = async (data) => {
    const id = `store-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newStore: StoreEntity = {
      id,
      code: data.code,
      name: data.name,
      baseUrl: data.baseUrl ?? null,
      currencyCode: data.currencyCode,
      isActive: data.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    stores.set(id, newStore);
    return { ...newStore };
  };

  storeRepository.update = async (id, data) => {
    const s = stores.get(id);
    if (!s) throw new Error("Store not found");
    const updated: StoreEntity = {
      ...s,
      ...(data.name !== undefined && { name: data.name }),
      ...(data.baseUrl !== undefined && { baseUrl: data.baseUrl }),
      ...(data.currencyCode !== undefined && { currencyCode: data.currencyCode }),
      ...(typeof data.isActive === "boolean" && { isActive: data.isActive }),
      updatedAt: new Date(),
    };
    stores.set(id, updated);
    return { ...updated };
  };

  // 5. Mock BatchRepository
  batchRepository.findById = async (id: string) => {
    const b = batches.get(id);
    return b ? { ...b, costs: b.costs ? [...b.costs] : [] } : null;
  };

  batchRepository.findByCode = async (code: string) => {
    for (const b of batches.values()) {
      if (b.code === code) return { ...b };
    }
    return null;
  };

  batchRepository.findMany = async (filter) => {
    let list = Array.from(batches.values());
    if (filter.storeId) list = list.filter((b) => b.storeId === filter.storeId);
    if (filter.status) list = list.filter((b) => b.status === filter.status);
    const total = list.length;
    const page = filter.page || 1;
    const limit = filter.limit || 20;
    const skip = (page - 1) * limit;
    return { batches: list.slice(skip, skip + limit), total };
  };

  batchRepository.create = async (data) => {
    const id = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const s = stores.get(data.storeId);
    const newBatch: BatchEntity = {
      id,
      storeId: data.storeId,
      code: data.code,
      name: data.name,
      currencyCode: data.currencyCode,
      visaRate: data.visaRate,
      visaRateDate: data.visaRateDate ?? null,
      rateIdr: data.rateIdr,
      feeType: data.feeType as any,
      feeValue: data.feeValue,
      roundingIdr: data.roundingIdr ?? 100,
      minPaidPercent: data.minPaidPercent ?? 50,
      allocateBy: (data.allocateBy ?? "WEIGHT") as any,
      cutoffAt: data.cutoffAt ?? null,
      storeEndsAt: data.storeEndsAt ?? null,
      status: "OPEN",
      storeOrderNo: null,
      actualCostForeign: null,
      actualRateIdr: null,
      invoiceSeq: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      store: s ? { id: s.id, code: s.code, name: s.name, currencyCode: s.currencyCode } : undefined,
      costs: [],
    };
    batches.set(id, newBatch);
    return { ...newBatch };
  };

  batchRepository.update = async (id, data) => {
    const b = batches.get(id);
    if (!b) throw new Error("Batch not found");
    const updated: BatchEntity = {
      ...b,
      ...(data as Partial<BatchEntity>),
      updatedAt: new Date(),
    };
    batches.set(id, updated);
    return { ...updated };
  };

  batchRepository.updateStatus = async (id, status) => {
    const b = batches.get(id);
    if (!b) throw new Error("Batch not found");
    const updated: BatchEntity = { ...b, status: status as any, updatedAt: new Date() };
    batches.set(id, updated);
    return { ...updated };
  };

  batchRepository.updateRate = async (id, rateIdr) => {
    const b = batches.get(id);
    if (!b) throw new Error("Batch not found");
    const updated: BatchEntity = { ...b, rateIdr, updatedAt: new Date() };
    batches.set(id, updated);
    return { ...updated };
  };

  batchRepository.incrementInvoiceSeq = async (batchId) => {
    const b = batches.get(batchId);
    if (!b) throw new Error("Batch not found");
    b.invoiceSeq += 1;
    return b.invoiceSeq;
  };

  // 6. Mock OrderRepository
  const hydrateOrder = (o: OrderEntity): OrderEntity => {
    const items = Array.from(orderItems.values()).filter((i) => i.orderId === o.id);
    const b = batches.get(o.batchId);
    const c = customers.get(o.customerId);
    return {
      ...o,
      items: items.map((i) => ({ ...i })),
      fees: o.fees ? [...o.fees] : [],
      batch: b
        ? { id: b.id, code: b.code, name: b.name, status: b.status, currencyCode: b.currencyCode }
        : undefined,
      customer: c
        ? { id: c.id, name: c.name, phoneWa: c.phoneWa, mustPayFull: c.mustPayFull }
        : undefined,
    };
  };

  const recalcMockOrder = (orderId: string): OrderEntity => {
    const o = orders.get(orderId);
    if (!o) throw new Error("Order not found");
    const items = Array.from(orderItems.values()).filter((i) => i.orderId === orderId);
    const totals = calculateOrderTotals({
      items,
      fees: o.fees ?? [],
      discount: o.discount,
      paidAmount: o.paidAmount,
    });
    const nextStatus = deriveOrderStatusFromItems(
      o.status,
      items.map((i) => i.status)
    );
    o.status = nextStatus;
    o.itemsTotal = totals.itemsTotal;
    o.feesTotal = totals.feesTotal;
    o.totalAmount = totals.totalAmount;
    o.paymentStatus = totals.paymentStatus;
    o.updatedAt = new Date();
    return hydrateOrder(o);
  };

  orderRepository.findById = async (id, includeDeleted = false) => {
    const o = orders.get(id);
    if (!o) return null;
    if (!includeDeleted && o.deletedAt !== null) return null;
    return hydrateOrder(o);
  };

  orderRepository.findItemById = async (itemId) => {
    const item = orderItems.get(itemId);
    if (!item) return null;
    const o = orders.get(item.orderId);
    if (!o || o.deletedAt !== null) return null;
    return { ...item, order: hydrateOrder(o) };
  };

  orderRepository.findMany = async (filter) => {
    let list = Array.from(orders.values()).filter((o) => o.deletedAt === null);
    if (filter.batchId) list = list.filter((o) => o.batchId === filter.batchId);
    if (filter.customerId) list = list.filter((o) => o.customerId === filter.customerId);
    if (filter.status) list = list.filter((o) => o.status === filter.status);
    if (filter.paymentStatus) list = list.filter((o) => o.paymentStatus === filter.paymentStatus);
    if (filter.q) {
      const q = filter.q.toLowerCase();
      list = list.filter(
        (o) =>
          o.invoiceCode.toLowerCase().includes(q) ||
          o.shipName.toLowerCase().includes(q) ||
          o.shipPhone.includes(q)
      );
    }
    const total = list.length;
    const page = filter.page || 1;
    const limit = filter.limit || 20;
    const skip = (page - 1) * limit;
    return { orders: list.slice(skip, skip + limit).map(hydrateOrder), total };
  };

  orderRepository.findByCustomerId = async (customerId) => {
    return Array.from(orders.values())
      .filter((o) => o.customerId === customerId && o.deletedAt === null)
      .map(hydrateOrder);
  };

  orderRepository.createWithItems = async (data) => {
    const seq = await batchRepository.incrementInvoiceSeq(data.batchId);
    const invoiceCode = formatInvoiceCode(data.batchCode, seq);
    const id = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const totals = calculateOrderTotals({
      items: data.items,
      fees: [],
      discount: data.discount,
      paidAmount: 0,
    });

    const newOrder: OrderEntity = {
      id,
      invoiceCode,
      batchId: data.batchId,
      customerId: data.customerId,
      createdById: data.createdById,
      shipName: data.shipName,
      shipPhone: data.shipPhone,
      shipAddress: data.shipAddress,
      status: "OPEN",
      discount: totals.discount,
      itemsTotal: totals.itemsTotal,
      feesTotal: totals.feesTotal,
      totalAmount: totals.totalAmount,
      paidAmount: 0,
      paymentStatus: totals.paymentStatus,
      courier: null,
      trackingNumber: null,
      localShippingCost: 0,
      invoiceIssuedAt: null,
      cancelReason: null,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      fees: [],
    };
    orders.set(id, newOrder);

    for (const item of data.items) {
      const itemId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      orderItems.set(itemId, {
        id: itemId,
        orderId: id,
        name: item.name,
        url: item.url ?? null,
        qty: item.qty,
        priceForeign: item.priceForeign,
        rateSnapshot: item.rateSnapshot,
        unitPriceIdr: item.unitPriceIdr,
        feeIdr: item.feeIdr,
        weightG: item.weightG ?? null,
        status: "PENDING",
        note: item.note ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    return hydrateOrder(newOrder);
  };

  orderRepository.updateOrderAndRecalc = async (orderId, data) => {
    const o = orders.get(orderId);
    if (!o) throw new Error("Order not found");
    if (data.shipName !== undefined) o.shipName = data.shipName;
    if (data.shipPhone !== undefined) o.shipPhone = data.shipPhone;
    if (data.shipAddress !== undefined) o.shipAddress = data.shipAddress;
    if (data.discount !== undefined) o.discount = data.discount;
    return recalcMockOrder(orderId);
  };

  orderRepository.cancelOrderAndRecalc = async (orderId, reason) => {
    const o = orders.get(orderId);
    if (!o) throw new Error("Order not found");
    for (const item of orderItems.values()) {
      if (item.orderId === orderId && item.status !== "CANCELLED") {
        item.status = "CANCELLED";
      }
    }
    o.status = "CANCELLED";
    o.cancelReason = reason;
    return recalcMockOrder(orderId);
  };

  orderRepository.addItemAndRecalc = async (orderId, item) => {
    const itemId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    orderItems.set(itemId, {
      id: itemId,
      orderId,
      name: item.name,
      url: item.url ?? null,
      qty: item.qty,
      priceForeign: item.priceForeign,
      rateSnapshot: item.rateSnapshot,
      unitPriceIdr: item.unitPriceIdr,
      feeIdr: item.feeIdr,
      weightG: item.weightG ?? null,
      status: "PENDING",
      note: item.note ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return recalcMockOrder(orderId);
  };

  orderRepository.updateItemAndRecalc = async (itemId, orderId, data) => {
    const item = orderItems.get(itemId);
    if (!item) throw new Error("Item not found");
    Object.assign(item, {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.url !== undefined && { url: data.url }),
      ...(data.qty !== undefined && { qty: data.qty }),
      ...(data.priceForeign !== undefined && { priceForeign: data.priceForeign }),
      ...(data.unitPriceIdr !== undefined && { unitPriceIdr: data.unitPriceIdr }),
      ...(data.feeIdr !== undefined && { feeIdr: data.feeIdr }),
      ...(data.weightG !== undefined && { weightG: data.weightG }),
      ...(data.note !== undefined && { note: data.note }),
      updatedAt: new Date(),
    });
    return recalcMockOrder(orderId);
  };

  orderRepository.deleteItemAndRecalc = async (itemId, orderId) => {
    orderItems.delete(itemId);
    return recalcMockOrder(orderId);
  };

  orderRepository.updateItemStatusAndRecalc = async (itemId, orderId, status) => {
    const item = orderItems.get(itemId);
    if (!item) throw new Error("Item not found");
    item.status = status;
    item.updatedAt = new Date();
    return recalcMockOrder(orderId);
  };

  return { users, refreshTokens, customers, stores, batches, orders, orderItems };
}
