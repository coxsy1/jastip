import { db } from "../db/client.js";

export interface StoreEntity {
  id: string;
  code: string;
  name: string;
  baseUrl: string | null;
  currencyCode: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface StoreQueryFilter {
  isActive?: boolean;
  page?: number;
  limit?: number;
}

export class StoreRepository {
  async findById(id: string): Promise<StoreEntity | null> {
    return db.store.findUnique({ where: { id } }) as Promise<StoreEntity | null>;
  }

  async findByCode(code: string): Promise<StoreEntity | null> {
    return db.store.findUnique({ where: { code } }) as Promise<StoreEntity | null>;
  }

  async findMany(filter: StoreQueryFilter): Promise<{ stores: StoreEntity[]; total: number }> {
    const page = filter.page && filter.page > 0 ? filter.page : 1;
    const limit = filter.limit && filter.limit > 0 ? Math.min(filter.limit, 100) : 20;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (typeof filter.isActive === "boolean") {
      where.isActive = filter.isActive;
    }

    const [stores, total] = await Promise.all([
      db.store.findMany({ where, skip, take: limit, orderBy: { createdAt: "desc" } }),
      db.store.count({ where }),
    ]);

    return { stores: stores as StoreEntity[], total };
  }

  async create(data: {
    code: string;
    name: string;
    baseUrl?: string | null;
    currencyCode: string;
    isActive?: boolean;
  }): Promise<StoreEntity> {
    return db.store.create({
      data: {
        code: data.code,
        name: data.name,
        baseUrl: data.baseUrl ?? null,
        currencyCode: data.currencyCode,
        isActive: data.isActive ?? true,
      },
    }) as Promise<StoreEntity>;
  }

  async update(
    id: string,
    data: { name?: string; baseUrl?: string | null; currencyCode?: string; isActive?: boolean }
  ): Promise<StoreEntity> {
    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.baseUrl !== undefined) updateData.baseUrl = data.baseUrl;
    if (data.currencyCode !== undefined) updateData.currencyCode = data.currencyCode;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

    return db.store.update({ where: { id }, data: updateData }) as Promise<StoreEntity>;
  }
}

export const storeRepository = new StoreRepository();
