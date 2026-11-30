import { userRepository, type UserEntity } from "../../src/repositories/user.repository.js";
import { refreshTokenRepository, type RefreshTokenEntity } from "../../src/repositories/refresh-token.repository.js";
import { customerRepository, type CustomerEntity } from "../../src/repositories/customer.repository.js";
import { storeRepository, type StoreEntity } from "../../src/repositories/store.repository.js";
import { batchRepository, type BatchEntity } from "../../src/repositories/batch.repository.js";
import { hashPassword } from "../../src/utils/password.js";
import { USER_ROLES, CUSTOMER_TAGS } from "../../src/constants/index.js";

export async function setupInMemoryStore() {
  const users: Map<string, UserEntity> = new Map();
  const refreshTokens: Map<string, RefreshTokenEntity> = new Map();
  const customers: Map<string, CustomerEntity> = new Map();
  const stores: Map<string, StoreEntity> = new Map();
  const batches: Map<string, BatchEntity> = new Map();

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

  return { users, refreshTokens, customers, stores, batches };
}
