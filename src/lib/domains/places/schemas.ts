import { z } from "zod";

export const placeNameSchema = z.string().trim().min(1, "Enter a name").max(40);

/** A place, or a spot inside one (`parentId`): Home › Bedroom › Top drawer. */
export const createPlaceSchema = z.object({ name: placeNameSchema, parentId: z.string().nullish() });

export const editPlaceSchema = z.object({
	name: placeNameSchema.optional(),
	/** Move it inside another place, or to the top (null). */
	parentId: z.string().nullish(),
	/** Drag-to-reorder: the client computes the new lexorank from the place's final neighbors. */
	order: z.string().optional(),
	/** Where its supplies' spares are kept, or null for nowhere else. */
	restockFromId: z.string().nullish(),
	/** Its icon, a key from the app's set, or null for the default. */
	icon: z.string().max(40).nullish(),
});

/**
 * Whether an item is archived: the field every durable item's create and edit
 * schemas share. Where it is isn't here; that's the Places board's to change.
 */
export const itemArchiveFields = {
	archived: z.boolean().optional(),
};

export type CreatePlaceInput = z.infer<typeof createPlaceSchema>;
export type EditPlaceInput = z.infer<typeof editPlaceSchema>;
