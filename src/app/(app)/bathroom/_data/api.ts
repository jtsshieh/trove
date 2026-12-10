import type {
	BathroomProduct,
	BathroomType,
	ElectronicKind,
	FurnitureKind,
	GearKind,
	ItemBatch,
	ItemNature,
	ItemUnit,
	ItemVariant,
	Trip,
} from "@/generated/prisma/client";
import { api } from "@/lib/api/client";

import type { BathroomScanSuggestion, CreateBathroomProductInput, CreateBathroomTypeInput, EditBathroomProductInput, EditBathroomTypeInput } from "./schemas";
import type {
	AddBatchInput,
	BulkMarkUnitsInput,
	CreateVariantInput,
	EditVariantInput,
	FinishUnitInput,
	MoveUnitsInput,
	OpenUnitInput,
	RefillUnitInput,
	UseOneInput,
	VariantStock,
} from "@/lib/domains/supplies/schemas";
import type { WithImages } from "@/lib/item-images";

/** A variant carrying the per-variant on-hand/state breakdown the fetcher computes. */
export type BathroomVariantWithStock = ItemVariant & {
	stock: VariantStock;
};

/** A catalog product with its ordered variants (each with stock). */
export type BathroomProductWithVariants = BathroomProduct &
	WithImages & {
		/** How it's tracked, from its item. */
		nature: ItemNature;
		/** Its row in the shared item registry, which its homes hang off. */
		itemId: string;
		/** Where it's used, one per top-level place, and where the spares wait (null: there too). */
		homes: SupplyHomeRef[];
		variants: BathroomVariantWithStock[];
		/** What it goes with, and what goes with it. */
		forProduct?: LinkedProduct | null;
		accessories?: LinkedProduct[];
	};

/** A supply's home: where it's used, and where its spares wait (null: the same place). */
export type SupplyHomeRef = { placeId: string; stockPlaceId: string | null };

/** A linked product, named but not loaded in full. */
export type LinkedProduct = Pick<BathroomProduct, "id" | "name" | "line" | "scent" | "brandName">;

/** A unit with its variant + product, and the trip it's out on (for Inventory's Out tab). */
export type BathroomUnitWithProduct = ItemUnit & {
	variant: ItemVariant & { product: BathroomProduct & { nature: ItemNature } };
	trip: Pick<Trip, "name" | "end"> | null;
};

/** Client-side fetch functions for the bathroom resources. */

export const fetchBathroomProducts = () => api.get<BathroomProductWithVariants[]>("/api/bathroom-products");

/** A supply from any app, in a Bathroom product's shape; `app` says which app keeps it. */
export type SupplyProduct = BathroomProductWithVariants &
	({ app: "bathroom"; kind: null } | { app: "home"; kind: FurnitureKind } | { app: "gear"; kind: GearKind } | { app: "electronics"; kind: ElectronicKind });

export const fetchSupplies = () => api.get<SupplyProduct[]>("/api/supplies");

export const fetchBathroomUnits = () => api.get<BathroomUnitWithProduct[]>("/api/bathroom-units");

export const fetchBathroomTypes = () => api.get<BathroomType[]>("/api/bathroom-types");

export const createBathroomProduct = (input: CreateBathroomProductInput) => api.post<BathroomProductWithVariants>("/api/bathroom-products", input);

export const editBathroomProduct = (id: string, input: EditBathroomProductInput) =>
	api.patch<BathroomProductWithVariants>(`/api/bathroom-products/${id}`, input);

export const deleteBathroomProduct = (id: string) => api.del<{ ok: true }>(`/api/bathroom-products/${id}`);

/** Scan one uploaded photo and get suggested product fields (best-effort). */
export const scanBathroomImage = (imageKey: string) => api.post<{ suggestion: BathroomScanSuggestion | null }>("/api/bathroom-products/scan", { imageKey });

export const reorderBathroomProduct = (id: string, order: string) => api.patch<{ ok: true }>(`/api/bathroom-products/${id}/order`, { order });

export const addBathroomVariant = (productId: string, input: CreateVariantInput) =>
	api.post<ItemVariant>(`/api/bathroom-products/${productId}/variants`, input);

/** Add a size to a supply outside Bathroom, by its item. */
export const addItemVariant = (itemId: string, input: CreateVariantInput) => api.post<ItemVariant>(`/api/items/${itemId}/variants`, input);

/** Delete a size never bought or used (409s otherwise). */
export const deleteUnusedVariant = (id: string) => api.del<{ ok: true }>(`/api/variants/${id}?unused=1`);

export const editBathroomVariant = (id: string, input: EditVariantInput) => api.patch<ItemVariant>(`/api/variants/${id}`, input);

export const deleteBathroomVariant = (id: string) => api.del<{ ok: true }>(`/api/variants/${id}`);

export const reorderBathroomVariant = (id: string, order: string) => api.patch<{ ok: true }>(`/api/variants/${id}/order`, { order });

export const addBathroomBatch = (variantId: string, input: AddBatchInput) => api.post<ItemBatch>(`/api/variants/${variantId}/batches`, input);

/** Replace a supply's homes (one per top-level place) and their stock places. */
export const setSupplyHomes = (itemId: string, homes: SupplyHomeRef[]) => api.put<SupplyHomeRef[]>(`/api/items/${itemId}/homes`, { homes });

/** Retire one on-hand unit of a variant ("use one"), from one place when given. */
export const useOneBathroomVariant = (variantId: string, input: UseOneInput = {}) => api.post<{ id: string }>(`/api/variants/${variantId}/use`, input);

/** Open a sealed unit at a place, brought from another place when `fromPlaceId` is given. */
export const openBathroomUnit = (variantId: string, input: OpenUnitInput) =>
	api.post<{ unitId: string; sealedLeft: number; broughtFromId: string | null }>(`/api/variants/${variantId}/open`, input);

/** Finish the open unit at a place; the next sealed one there opens. */
export const finishBathroomUnit = (variantId: string, input: FinishUnitInput) =>
	api.post<{ openedNext: boolean; stillOpen: number; sealedLeft: number; broughtFromId: string | null }>(`/api/variants/${variantId}/finish`, input);

/** Refill the open bottle at a place from one of the product's refills. */
export const refillBathroomUnit = (variantId: string, input: RefillUnitInput) => api.post<{ refillsLeft: number }>(`/api/variants/${variantId}/refill`, input);

/** Move several launderable units of a variant to a target state at once. */
export const bulkMarkBathroomUnits = (variantId: string, input: BulkMarkUnitsInput) =>
	api.post<{ updated: number }>(`/api/variants/${variantId}/bulk-mark`, input);

/** Move on-hand units of a variant from one place to another. */
export const moveBathroomUnits = (variantId: string, input: MoveUnitsInput) => api.post<{ updated: number }>(`/api/variants/${variantId}/move`, input);

export const checkInBathroomUnit = (id: string) => api.post<{ id: string }>(`/api/units/${id}/check-in`, {});

export const createBathroomType = (input: CreateBathroomTypeInput) => api.post<BathroomType>("/api/bathroom-types", input);

export const editBathroomType = (name: string, input: EditBathroomTypeInput) =>
	api.patch<BathroomType>(`/api/bathroom-types/${encodeURIComponent(name)}`, input);

export const deleteBathroomType = (name: string) => api.del<{ ok: true }>(`/api/bathroom-types/${encodeURIComponent(name)}`);
