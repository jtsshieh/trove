import { z } from "zod";

export const createBrandSchema = z.object({
	name: z.string(),
});

export const editBrandSchema = z.object({
	name: z.string().optional(),
	/** An uploaded brandmark's image key; null clears it. */
	logoKey: z.string().nullable().optional(),
});

export type CreateBrandInput = z.infer<typeof createBrandSchema>;
export type EditBrandInput = z.infer<typeof editBrandSchema>;
