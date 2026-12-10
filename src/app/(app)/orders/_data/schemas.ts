import { z } from "zod";

const cents = z.number().int().min(0).max(10_000_000).nullish();

/** The apps an order line can belong to; Bathroom's lines are its bought batches. */
export const orderAppSchema = z.enum(["closet", "electronics", "gear", "containers", "home", "bathroom"]);
/** Apps whose items take a new line here. Bathroom lines come from buying in Inventory, with their units. */
export const addableAppSchema = z.enum(["closet", "electronics", "gear", "containers", "home"]);

/** What every line of one order shares: where, which order, when. */
export const orderHeaderSchema = z.object({
	retailer: z.string().trim().min(1).max(80),
	orderNumber: z.string().trim().max(80).nullish(),
	orderedAt: z.date().nullish(),
});

/** One line's own numbers. Prices are per unit (per pack for a multipack). */
export const lineFieldsSchema = z.object({
	quantity: z.number().int().min(1).max(999),
	packSize: z.number().int().min(1).max(100).optional(),
	unitPriceCents: cents,
	listPriceCents: cents,
});

export const lineRefSchema = z.object({ app: orderAppSchema, id: z.string() });
export type LineRef = z.infer<typeof lineRefSchema>;

/** A new line: an item added to an order (a new order, when nothing else shares its header). */
export const addLineSchema = orderHeaderSchema.extend(lineFieldsSchema.shape).extend({ app: addableAppSchema, itemId: z.string() });
export type AddLineInput = z.infer<typeof addLineSchema>;

export const editLineSchema = lineFieldsSchema.partial();
export type EditLineInput = z.infer<typeof editLineSchema>;

/** Re-heading an order: every one of its lines takes the new retailer, number and date. */
export const editHeaderSchema = orderHeaderSchema.extend({ lines: z.array(lineRefSchema).min(1).max(200) });
export type EditHeaderInput = z.infer<typeof editHeaderSchema>;
