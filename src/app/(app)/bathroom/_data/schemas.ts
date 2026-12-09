import { z } from "zod";

import { itemImagesSchema } from "@/lib/item-images";
import { itemArchiveFields } from "@/lib/domains/places/schemas";

import { BathroomCategory, BathroomForm, BathroomNature, BathroomUnitState } from "@/generated/prisma/enums";

/**
 * One variant of a bathroom product (e.g. a 250 mL bottle). `capacityMl` is the
 * canonical volume in milliliters — the dialog stores it via `parseVolumeInput`,
 * letting the user type in mL or fl oz. A variant with no recorded size is allowed.
 */
export const bathroomVariantInputSchema = z.object({
	label: z.string().nullish(),
	capacityMl: z.number().positive().nullish(),
	weightG: z.number().positive().nullish(),
	count: z.number().int().positive().nullish(),
	imageKey: z.string().nullish(),
	/** A refill (a pouch) for the product's bottles, used up refilling an open one. */
	isRefill: z.boolean().optional(),
});

export const createBathroomProductSchema = z.object({
	name: z.string().min(1),
	line: z.string().nullish(),
	scent: z.string().nullish(),
	nature: z.enum([BathroomNature.Consumable, BathroomNature.Appliance, BathroomNature.Launderable]),
	// Only meaningful for Consumables; the UI hides it otherwise and the form is
	// what drives TSA liquids compliance downstream.
	form: z.enum([BathroomForm.Liquid, BathroomForm.Gel, BathroomForm.Aerosol, BathroomForm.Cream, BathroomForm.Paste, BathroomForm.Powder]).nullish(),
	notes: z.string().nullish(),
	/** Sizes read in this unit instead of the user's setting; null follows the setting. */
	sizeUnit: z.enum(["Milliliters", "FluidOunces"]).nullish(),
	type: z.string().nullish(),
	brand: z.string().nullish(),
	images: itemImagesSchema.optional(),
	...itemArchiveFields,
	/** The product this goes with (a toothbrush, for its travel case); null for none. */
	forId: z.string().nullish(),
	variants: z.array(bathroomVariantInputSchema).min(1),
});

export const editBathroomProductSchema = z.object({
	name: z.string().min(1).optional(),
	line: z.string().nullish(),
	scent: z.string().nullish(),
	nature: z.enum([BathroomNature.Consumable, BathroomNature.Appliance, BathroomNature.Launderable]).optional(),
	form: z.enum([BathroomForm.Liquid, BathroomForm.Gel, BathroomForm.Aerosol, BathroomForm.Cream, BathroomForm.Paste, BathroomForm.Powder]).nullish(),
	notes: z.string().nullish(),
	/** Sizes read in this unit instead of the user's setting; null follows the setting. */
	sizeUnit: z.enum(["Milliliters", "FluidOunces"]).nullish(),
	type: z.string().nullish(),
	brand: z.string().nullish(),
	images: itemImagesSchema.optional(),
	...itemArchiveFields,
	forId: z.string().nullish(),
});

/** Add a single variant to an existing product. */
export const createBathroomVariantSchema = bathroomVariantInputSchema;

export const editBathroomVariantSchema = z.object({
	label: z.string().nullish(),
	capacityMl: z.number().positive().nullish(),
	weightG: z.number().positive().nullish(),
	count: z.number().int().positive().nullish(),
	imageKey: z.string().nullish(),
	isRefill: z.boolean().optional(),
});

/**
 * Drag-to-reorder a product or variant. The client (controlled @dnd-kit board)
 * computes the new lexorank from its final neighbours and sends it directly.
 */
export const changeBathroomOrderSchema = z.object({
	order: z.string(),
});

/**
 * Acquire a batch of a variant: creates the BathroomBatch AND inserts `quantity`
 * BathroomUnit rows (state = InStock) in one transaction.
 */
export const addBathroomBatchSchema = z.object({
	quantity: z.number().int().min(1).max(999),
	acquiredAt: z.date().optional(),
	retailer: z.string().nullish(),
	orderNumber: z.string().nullish(),
	unitPriceCents: z.number().int().nonnegative().nullish(),
	/** Where the new units are kept; null for no place. The client always picks one. */
	placeId: z.string().nullable(),
});

/**
 * Move `count` on-hand units of a variant from one place to another (null = the
 * units with no place). Units out on a trip stay put.
 */
export const moveBathroomUnitsSchema = z.object({
	fromPlaceId: z.string().nullable(),
	toPlaceId: z.string(),
	count: z.number().int().min(1).max(999),
});

/** A place's units: a place id, or null for the units with no place. */
const placeIdSchema = z.string().nullable();

/**
 * Start using a stored unit at a place, from the place or its spots. With
 * `fromPlaceId`, one is brought from there instead ("bring one from Home").
 */
export const openBathroomUnitSchema = z.object({
	placeId: placeIdSchema,
	fromPlaceId: placeIdSchema.optional(),
});

/** Finish the in-use unit at a place; the next stored one there comes into use. */
export const finishBathroomUnitSchema = z.object({
	placeId: placeIdSchema,
});

/**
 * Refill the open bottle at a place from one of the product's refills, taken from
 * `fromPlaceId` when given, else from the same place.
 */
export const refillBathroomUnitSchema = z.object({
	placeId: placeIdSchema,
	fromPlaceId: placeIdSchema.optional(),
});

/**
 * "Use one": retire one on-hand unit, from one place when `placeId` is given, and
 * only a sealed one when `state` says so.
 */
export const useOneBathroomVariantSchema = z.object({
	placeId: placeIdSchema.optional(),
	state: z.literal(BathroomUnitState.InStock).optional(),
});

/**
 * Bulk launderable transition: move `count` units of a variant to a target state
 * (e.g. mark several towels dirty, or wash several at once). The server picks the
 * source units appropriate for the target.
 */
export const bulkMarkBathroomUnitsSchema = z.object({
	to: z.enum([BathroomUnitState.InStock, BathroomUnitState.InUse, BathroomUnitState.Dirty]),
	count: z.number().int().min(1).max(999),
});

/** LLM scan-to-fill: identify one product from a single uploaded image. */
export const scanBathroomImageSchema = z.object({
	imageKey: z.string(),
});

const bathroomCategorySchema = z.enum(BathroomCategory);

export const createBathroomTypeSchema = z.object({
	name: z.string().min(1),
	category: bathroomCategorySchema,
});

/** Rename a type, move it to another category, or both. */
export const editBathroomTypeSchema = z.object({
	name: z.string().min(1).optional(),
	category: bathroomCategorySchema.optional(),
});

export type BathroomVariantInput = z.infer<typeof bathroomVariantInputSchema>;
export type CreateBathroomProductInput = z.infer<typeof createBathroomProductSchema>;
export type EditBathroomProductInput = z.infer<typeof editBathroomProductSchema>;
export type CreateBathroomVariantInput = z.infer<typeof createBathroomVariantSchema>;
export type EditBathroomVariantInput = z.infer<typeof editBathroomVariantSchema>;
export type AddBathroomBatchInput = z.infer<typeof addBathroomBatchSchema>;
export type BulkMarkBathroomUnitsInput = z.infer<typeof bulkMarkBathroomUnitsSchema>;
export type MoveBathroomUnitsInput = z.infer<typeof moveBathroomUnitsSchema>;
export type OpenBathroomUnitInput = z.infer<typeof openBathroomUnitSchema>;
export type FinishBathroomUnitInput = z.infer<typeof finishBathroomUnitSchema>;
export type RefillBathroomUnitInput = z.infer<typeof refillBathroomUnitSchema>;
export type UseOneBathroomVariantInput = z.infer<typeof useOneBathroomVariantSchema>;
export type CreateBathroomTypeInput = z.infer<typeof createBathroomTypeSchema>;
export type EditBathroomTypeInput = z.infer<typeof editBathroomTypeSchema>;

/** What the LLM scan returns to prefill the create form. All fields optional. */
export interface BathroomScanSuggestion {
	name?: string;
	line?: string;
	scent?: string;
	nature?: BathroomNature;
	form?: BathroomForm;
	type?: string;
	brand?: string;
}

/**
 * What's at one place. A consumable's InStock units are sealed; InUse ones are
 * checked out for a trip (a towel's: in use), and Open ones are being used up.
 */
export interface PlaceStock {
	onHand: number;
	inStock: number;
	open: number;
	inUse: number;
}

/** Per-variant on-hand counts computed by the fetchers (non-Gone units). */
export interface VariantStock {
	onHand: number;
	inStock: number;
	open: number;
	inUse: number;
	dirty: number;
	/** On-hand units by place id; units with no place are under `UNPLACED`. */
	byPlace: Record<string, PlaceStock>;
	/** Places where it was used up and none are left, so the board can say "None left". */
	ranOutAt: string[];
}

/** Where a unit checked out for a trip goes back to: open if it had been opened. */
export function shelfState(unit: { openedAt: Date | null }) {
	return unit.openedAt ? BathroomUnitState.Open : BathroomUnitState.InStock;
}

/** The `VariantStock.byPlace` key for units with no place. */
export const UNPLACED = "";

export const BATHROOM_UNIT_STATES = Object.values(BathroomUnitState);
