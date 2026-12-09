import { FurnitureKind } from "@/generated/prisma/enums";
import { z } from "zod";

import { itemImagesSchema } from "@/lib/item-images";
import { itemArchiveFields } from "@/lib/domains/places/schemas";

const kindSchema = z.enum(Object.values(FurnitureKind) as [FurnitureKind, ...FurnitureKind[]]);

/** One order an item's units came from. Edits send the whole list, which replaces the old one. */
export const furnitureOrderSchema = z.object({
	retailer: z.string().trim().min(1).max(80),
	orderNumber: z.string().trim().max(80).nullish(),
	orderedAt: z.date().nullish(),
	quantity: z.number().int().min(1).max(999),
	unitPriceCents: z.number().int().min(0).max(10_000_000).nullish(),
	listPriceCents: z.number().int().min(0).max(10_000_000).nullish(),
	currency: z
		.string()
		.regex(/^[A-Z]{3}$/)
		.optional(),
});
export type FurnitureOrderInput = z.infer<typeof furnitureOrderSchema>;

/** The fields create and edit share; `name` and `kind` are required on create. */
const furnitureFields = {
	brand: z.string().nullish(),
	line: z.string().nullish(),
	model: z.string().nullish(),
	color: z.string().nullish(),
	size: z.string().max(40).nullish(),
	acquiredAt: z.date().nullish(),
	...itemArchiveFields,
	quantity: z.number().int().min(1).max(999).optional(),
	notes: z.string().nullish(),
	images: itemImagesSchema.optional(),
	orders: z.array(furnitureOrderSchema).max(50).optional(),
	/** The piece this goes with (a desk frame, for its desktop); null for none. */
	forId: z.string().nullish(),
};

export const createFurnitureSchema = z.object({
	name: z.string().min(1, "Enter a name"),
	kind: kindSchema,
	...furnitureFields,
});

export const editFurnitureSchema = z.object({
	name: z.string().min(1, "Enter a name").optional(),
	kind: kindSchema.optional(),
	...furnitureFields,
});

/** Drag-to-reorder: the client computes the new lexorank from the item's final neighbors. */
export const changeFurnitureOrderSchema = z.object({
	order: z.string(),
});

export type CreateFurnitureInput = z.infer<typeof createFurnitureSchema>;
export type EditFurnitureInput = z.infer<typeof editFurnitureSchema>;
