import type { BathroomBatch, BathroomProduct, BathroomType, BathroomVariant, Prisma } from "@/generated/prisma/client";
import { api } from "@/lib/api/client";

import type {
	AddBathroomBatchInput,
	BathroomScanSuggestion,
	BulkMarkBathroomUnitsInput,
	CreateBathroomProductInput,
	CreateBathroomTypeInput,
	CreateBathroomVariantInput,
	EditBathroomProductInput,
	EditBathroomTypeInput,
	EditBathroomVariantInput,
	FinishBathroomUnitInput,
	MoveBathroomUnitsInput,
	OpenBathroomUnitInput,
	RefillBathroomUnitInput,
	UseOneBathroomVariantInput,
	VariantStock,
} from "./schemas";
import type { WithImages } from "@/lib/item-images";

/** A variant carrying the per-variant on-hand/state breakdown the fetcher computes. */
export type BathroomVariantWithStock = BathroomVariant & {
	stock: VariantStock;
};

/** A catalog product with its ordered variants (each with stock). */
export type BathroomProductWithVariants = BathroomProduct &
	WithImages & {
		variants: BathroomVariantWithStock[];
		/** What it goes with, and what goes with it. */
		forProduct?: LinkedProduct | null;
		accessories?: LinkedProduct[];
	};

/** A linked product, named but not loaded in full. */
export type LinkedProduct = Pick<BathroomProduct, "id" | "name" | "line" | "scent" | "brandName">;

/** A unit with its variant + product, and the trip it's out on (for Inventory's Out tab). */
export type BathroomUnitWithProduct = Prisma.BathroomUnitGetPayload<{
	include: { variant: { include: { product: true } }; trip: { select: { name: true; end: true } } };
}>;

/** Client-side fetch functions for the bathroom resources. */

export const fetchBathroomProducts = () => api.get<BathroomProductWithVariants[]>("/api/bathroom-products");

export const fetchBathroomUnits = () => api.get<BathroomUnitWithProduct[]>("/api/bathroom-units");

export const fetchBathroomTypes = () => api.get<BathroomType[]>("/api/bathroom-types");

export const createBathroomProduct = (input: CreateBathroomProductInput) => api.post<BathroomProductWithVariants>("/api/bathroom-products", input);

export const editBathroomProduct = (id: string, input: EditBathroomProductInput) =>
	api.patch<BathroomProductWithVariants>(`/api/bathroom-products/${id}`, input);

export const deleteBathroomProduct = (id: string) => api.del<{ ok: true }>(`/api/bathroom-products/${id}`);

/** Scan one uploaded photo and get suggested product fields (best-effort). */
export const scanBathroomImage = (imageKey: string) => api.post<{ suggestion: BathroomScanSuggestion | null }>("/api/bathroom-products/scan", { imageKey });

export const reorderBathroomProduct = (id: string, order: string) => api.patch<{ ok: true }>(`/api/bathroom-products/${id}/order`, { order });

export const addBathroomVariant = (productId: string, input: CreateBathroomVariantInput) =>
	api.post<BathroomVariant>(`/api/bathroom-products/${productId}/variants`, input);

export const editBathroomVariant = (id: string, input: EditBathroomVariantInput) => api.patch<BathroomVariant>(`/api/bathroom-variants/${id}`, input);

export const deleteBathroomVariant = (id: string) => api.del<{ ok: true }>(`/api/bathroom-variants/${id}`);

export const reorderBathroomVariant = (id: string, order: string) => api.patch<{ ok: true }>(`/api/bathroom-variants/${id}/order`, { order });

export const addBathroomBatch = (variantId: string, input: AddBathroomBatchInput) =>
	api.post<BathroomBatch>(`/api/bathroom-variants/${variantId}/batches`, input);

/** Retire one on-hand unit of a variant ("use one"), from one place when given. */
export const useOneBathroomVariant = (variantId: string, input: UseOneBathroomVariantInput = {}) =>
	api.post<{ id: string }>(`/api/bathroom-variants/${variantId}/use`, input);

/** Open a sealed unit at a place, brought from another place when `fromPlaceId` is given. */
export const openBathroomUnit = (variantId: string, input: OpenBathroomUnitInput) =>
	api.post<{ unitId: string; sealedLeft: number }>(`/api/bathroom-variants/${variantId}/open`, input);

/** Finish the open unit at a place; the next sealed one there opens. */
export const finishBathroomUnit = (variantId: string, input: FinishBathroomUnitInput) =>
	api.post<{ openedNext: boolean; stillOpen: number; sealedLeft: number }>(`/api/bathroom-variants/${variantId}/finish`, input);

/** Refill the open bottle at a place from one of the product's refills. */
export const refillBathroomUnit = (variantId: string, input: RefillBathroomUnitInput) =>
	api.post<{ refillsLeft: number }>(`/api/bathroom-variants/${variantId}/refill`, input);

/** Move several launderable units of a variant to a target state at once. */
export const bulkMarkBathroomUnits = (variantId: string, input: BulkMarkBathroomUnitsInput) =>
	api.post<{ updated: number }>(`/api/bathroom-variants/${variantId}/bulk-mark`, input);

/** Move on-hand units of a variant from one place to another. */
export const moveBathroomUnits = (variantId: string, input: MoveBathroomUnitsInput) =>
	api.post<{ updated: number }>(`/api/bathroom-variants/${variantId}/move`, input);

export const checkInBathroomUnit = (id: string) => api.post<{ id: string }>(`/api/bathroom-units/${id}/check-in`, {});

export const createBathroomType = (input: CreateBathroomTypeInput) => api.post<BathroomType>("/api/bathroom-types", input);

export const editBathroomType = (name: string, input: EditBathroomTypeInput) =>
	api.patch<BathroomType>(`/api/bathroom-types/${encodeURIComponent(name)}`, input);

export const deleteBathroomType = (name: string) => api.del<{ ok: true }>(`/api/bathroom-types/${encodeURIComponent(name)}`);
