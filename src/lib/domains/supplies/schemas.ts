import { z } from "zod";

import { UnitState } from "@/generated/prisma/enums";

/**
 * One size of a supply (e.g. a 250 mL bottle, a 2-pack of screen protectors). `capacityMl` is the
 * canonical volume in milliliters — the dialog stores it via `parseVolumeInput`,
 * letting the user type in mL or fl oz. A variant with no recorded size is allowed.
 */
export const variantInputSchema = z.object({
	label: z.string().nullish(),
	capacityMl: z.number().positive().nullish(),
	weightG: z.number().positive().nullish(),
	count: z.number().int().positive().nullish(),
	imageKey: z.string().nullish(),
	/** A refill (a pouch) for the product's bottles, used up refilling an open one. */
	isRefill: z.boolean().optional(),
});

/** Add a single variant to an existing product. */
export const createVariantSchema = variantInputSchema;

export const editVariantSchema = z.object({
	label: z.string().nullish(),
	capacityMl: z.number().positive().nullish(),
	weightG: z.number().positive().nullish(),
	count: z.number().int().positive().nullish(),
	imageKey: z.string().nullish(),
	isRefill: z.boolean().optional(),
});

/**
 * Acquire a batch of a variant: creates the ItemBatch AND inserts `quantity`
 * ItemUnit rows (state = InStock) in one transaction.
 */
export const addBatchSchema = z.object({
	quantity: z.number().int().min(1).max(999),
	acquiredAt: z.coerce.date().optional(),
	retailer: z.string().nullish(),
	orderNumber: z.string().nullish(),
	unitPriceCents: z.number().int().nonnegative().nullish(),
	/** The price before any discount, per unit. */
	listPriceCents: z.number().int().nonnegative().nullish(),
	/** Where the new units are kept; null for no place. The client always picks one. */
	placeId: z.string().nullable(),
	/** Put one into use at this place right away (it's the supply's home and none is in use there). */
	startAt: z.string().nullish(),
	/** A refill: use one right away on the bottle in use at this place. */
	refillAt: z.string().nullish(),
});

/** A supply's homes, one per top-level place, each with where its spares wait. */
export const setHomesSchema = z.object({
	homes: z.array(z.object({ placeId: z.string(), stockPlaceId: z.string().nullish() })).max(20),
});

/**
 * Move `count` on-hand units of a variant from one place to another (null = the
 * units with no place). Units out on a trip stay put.
 */
export const moveUnitsSchema = z.object({
	fromPlaceId: z.string().nullable(),
	toPlaceId: z.string(),
	count: z.number().int().min(1).max(999),
	/** Only units in these states; else stored ones go first, then the rest. */
	states: z.array(z.enum(UnitState)).optional(),
});

/** A place's units: a place id, or null for the units with no place. */
const placeIdSchema = z.string().nullable();

/**
 * Start using a stored unit at a place, from the place or its spots. With
 * `fromPlaceId`, one is brought from there instead ("bring one from Home").
 */
export const openUnitSchema = z.object({
	placeId: placeIdSchema,
	fromPlaceId: placeIdSchema.optional(),
});

/** Finish the in-use unit at a place; the next stored one there comes into use. */
export const finishUnitSchema = z.object({
	placeId: placeIdSchema,
});

/**
 * Refill the open bottle at a place from one of the product's refills, taken from
 * `fromPlaceId` when given, else from the same place.
 */
export const refillUnitSchema = z.object({
	placeId: placeIdSchema,
	fromPlaceId: placeIdSchema.optional(),
});

/**
 * "Use one": retire one on-hand unit, from one place when `placeId` is given, and
 * only a sealed one when `state` says so.
 */
export const useOneSchema = z.object({
	placeId: placeIdSchema.optional(),
	state: z.literal(UnitState.InStock).optional(),
});

/**
 * Bulk launderable transition: move `count` units of a variant to a target state
 * (e.g. mark several towels dirty, or wash several at once). The server picks the
 * source units appropriate for the target.
 */
export const bulkMarkUnitsSchema = z.object({
	to: z.enum([UnitState.InStock, UnitState.InUse, UnitState.Dirty]),
	count: z.number().int().min(1).max(999),
});

const counted = z.number().int().min(0).max(999);

/**
 * A stock count at a location (a top-level place and everything in it): for each
 * supply counted, how many of each size are in use and spare there (a refill is
 * only ever spare). New ones go where its in-use ones are used (`inUseAt`) and
 * where its spares wait (`spareAt`), both inside the location.
 */
export const countStockSchema = z.object({
	locationId: z.string(),
	supplies: z
		.array(
			z.object({
				itemId: z.string(),
				inUseAt: z.string(),
				spareAt: z.string(),
				sizes: z
					.array(z.object({ variantId: z.string(), inUse: counted.optional(), spare: counted }))
					.min(1)
					.max(50),
			}),
		)
		.min(1)
		.max(1000),
});

export type CountStockInput = z.infer<typeof countStockSchema>;
export type VariantInput = z.infer<typeof variantInputSchema>;
export type CreateVariantInput = z.infer<typeof createVariantSchema>;
export type EditVariantInput = z.infer<typeof editVariantSchema>;
export type AddBatchInput = z.infer<typeof addBatchSchema>;
export type SetHomesInput = z.infer<typeof setHomesSchema>;
export type BulkMarkUnitsInput = z.infer<typeof bulkMarkUnitsSchema>;
export type MoveUnitsInput = z.infer<typeof moveUnitsSchema>;
export type OpenUnitInput = z.infer<typeof openUnitSchema>;
export type FinishUnitInput = z.infer<typeof finishUnitSchema>;
export type RefillUnitInput = z.infer<typeof refillUnitSchema>;
export type UseOneInput = z.infer<typeof useOneSchema>;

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
	return unit.openedAt ? UnitState.Open : UnitState.InStock;
}

/** The `VariantStock.byPlace` key for units with no place. */
export const UNPLACED = "";

export const UNIT_STATES = Object.values(UnitState);
