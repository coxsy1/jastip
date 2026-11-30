import { z } from "zod";

export const createStoreSchema = z.object({
  code: z
    .string()
    .min(1, "Kode store wajib diisi")
    .max(20)
    .transform((v) => v.toUpperCase().trim()),
  name: z.string().min(1, "Nama store wajib diisi").max(100),
  baseUrl: z.string().url("URL tidak valid").optional().or(z.literal("")),
  currencyCode: z
    .string()
    .min(3, "Kode mata uang minimal 3 karakter")
    .max(3)
    .transform((v) => v.toUpperCase().trim()),
  isActive: z.boolean().default(true),
});

export type CreateStoreInput = z.infer<typeof createStoreSchema>;

export const updateStoreSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  baseUrl: z.string().url("URL tidak valid").optional().or(z.literal("")),
  currencyCode: z
    .string()
    .min(3)
    .max(3)
    .transform((v) => v.toUpperCase().trim())
    .optional(),
  isActive: z.boolean().optional(),
});

export type UpdateStoreInput = z.infer<typeof updateStoreSchema>;
