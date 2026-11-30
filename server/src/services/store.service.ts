import { storeRepository, type StoreEntity, type StoreQueryFilter } from "../repositories/store.repository.js";
import { AppError } from "../utils/error.js";
import { ERROR_CODES } from "../constants/index.js";
import { writeAuditLog } from "../utils/audit.js";
import type { CreateStoreInput, UpdateStoreInput } from "../validators/store.validator.js";

export class StoreService {
  async listStores(filter: StoreQueryFilter): Promise<{ stores: StoreEntity[]; total: number }> {
    return storeRepository.findMany(filter);
  }

  async getStoreById(id: string): Promise<StoreEntity> {
    const store = await storeRepository.findById(id);
    if (!store) throw AppError.notFound("Store tidak ditemukan", ERROR_CODES.NOT_FOUND);
    return store;
  }

  async createStore(input: CreateStoreInput, actorId?: string): Promise<StoreEntity> {
    const existing = await storeRepository.findByCode(input.code);
    if (existing) {
      throw AppError.conflict("Kode store sudah digunakan", ERROR_CODES.CONFLICT, {
        field: "code",
        issue: "duplicate",
      });
    }

    const store = await storeRepository.create({
      code: input.code,
      name: input.name.trim(),
      baseUrl: input.baseUrl || null,
      currencyCode: input.currencyCode,
      isActive: input.isActive,
    });

    await writeAuditLog({
      actorId,
      entity: "stores",
      entityId: store.id,
      action: "CREATE_STORE",
      after: { code: store.code, name: store.name, currencyCode: store.currencyCode },
    });

    return store;
  }

  async updateStore(id: string, input: UpdateStoreInput, actorId?: string): Promise<StoreEntity> {
    const store = await storeRepository.findById(id);
    if (!store) throw AppError.notFound("Store tidak ditemukan", ERROR_CODES.NOT_FOUND);

    const updated = await storeRepository.update(id, {
      name: input.name?.trim(),
      baseUrl: input.baseUrl,
      currencyCode: input.currencyCode,
      isActive: input.isActive,
    });

    await writeAuditLog({
      actorId,
      entity: "stores",
      entityId: id,
      action: "UPDATE_STORE",
      before: { name: store.name, currencyCode: store.currencyCode, isActive: store.isActive },
      after: { name: updated.name, currencyCode: updated.currencyCode, isActive: updated.isActive },
    });

    return updated;
  }
}

export const storeService = new StoreService();
