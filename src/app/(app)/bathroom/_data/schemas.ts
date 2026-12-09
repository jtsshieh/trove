import { z } from "zod";

import { itemImagesSchema } from "@/lib/item-images";
import { variantInputSchema } from "@/lib/domains/supplies/schemas";
import { itemArchiveFields } from "@/lib/domains/places/schemas";

import { BathroomCategory, BathroomForm, ItemNature, UnitState } from "@/generated/prisma/enums";

export const createBathroomProductSchema = z.object({
	name: z.string().min(1),
	line: z.string().nullish(),
	scent: z.string().nullish(),
	nature: z.enum([ItemNature.Consumable, ItemNature.Durable, ItemNature.Launderable]),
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
	variants: z.array(variantInputSchema).min(1),
});

export const editBathroomProductSchema = z.object({
	name: z.string().min(1).optional(),
	line: z.string().nullish(),
	scent: z.string().nullish(),
	nature: z.enum([ItemNature.Consumable, ItemNature.Durable, ItemNature.Launderable]).optional(),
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

/**
 * Drag-to-reorder a product or variant. The client (controlled @dnd-kit board)
 * computes the new lexorank from its final neighbours and sends it directly.
 */
export const changeBathroomOrderSchema = z.object({
	order: z.string(),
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

export type CreateBathroomProductInput = z.infer<typeof createBathroomProductSchema>;
export type EditBathroomProductInput = z.infer<typeof editBathroomProductSchema>;
export type CreateBathroomTypeInput = z.infer<typeof createBathroomTypeSchema>;
export type EditBathroomTypeInput = z.infer<typeof editBathroomTypeSchema>;

/** What the LLM scan returns to prefill the create form. All fields optional. */
export interface BathroomScanSuggestion {
	name?: string;
	line?: string;
	scent?: string;
	nature?: ItemNature;
	form?: BathroomForm;
	type?: string;
	brand?: string;
}
