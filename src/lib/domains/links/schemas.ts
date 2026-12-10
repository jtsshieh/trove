import { z } from "zod";

/** Attach items to a host: they leave the board and go wherever it goes. */
export const attachSchema = z.object({
	itemIds: z.array(z.string()).min(1).max(100),
	hostId: z.string(),
});

/** Detach an item from its host, to a place of its own. */
export const detachSchema = z.object({ toPlaceId: z.string() });

/** Put an item in the set of another: they go together, each where it is. */
export const joinSetSchema = z.object({ withItemId: z.string() });

/**
 * Put one unit of a consumable on a host (a screen protector on a phone): a sealed
 * one from a place, or the one already in use there. `replace` uses up the one on it now.
 */
export const putOnSchema = z.object({
	hostId: z.string(),
	variantId: z.string(),
	/** Where the unit is now; null for one not placed yet. */
	fromPlaceId: z.string().nullable(),
	fromState: z.enum(["InStock", "Open"]),
	replace: z.boolean().default(true),
});

export type AttachInput = z.infer<typeof attachSchema>;
export type DetachInput = z.infer<typeof detachSchema>;
export type JoinSetInput = z.infer<typeof joinSetSchema>;
export type PutOnInput = z.input<typeof putOnSchema>;
