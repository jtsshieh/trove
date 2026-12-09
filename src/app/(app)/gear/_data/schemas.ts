import { GearKind } from "@/generated/prisma/enums";
import { z } from "zod";

import { itemImagesSchema } from "@/lib/item-images";
import { itemArchiveFields } from "@/lib/domains/places/schemas";

const kindSchema = z.enum(Object.values(GearKind) as [GearKind, ...GearKind[]]);

/** One order an item's units came from. Edits send the whole list, which replaces the old one. */
export const gearOrderSchema = z.object({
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
export type GearOrderInput = z.infer<typeof gearOrderSchema>;

/** The fields create and edit share; `name` and `kind` are required on create. */
const gearFields = {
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
	orders: z.array(gearOrderSchema).max(50).optional(),
};

export const createGearSchema = z.object({
	name: z.string().min(1, "Enter a name"),
	kind: kindSchema,
	...gearFields,
});

export const editGearSchema = z.object({
	name: z.string().min(1, "Enter a name").optional(),
	kind: kindSchema.optional(),
	...gearFields,
});

/** Drag-to-reorder: the client computes the new lexorank from the item's final neighbors. */
export const changeGearOrderSchema = z.object({
	order: z.string(),
});

export type CreateGearInput = z.infer<typeof createGearSchema>;
export type EditGearInput = z.infer<typeof editGearSchema>;
