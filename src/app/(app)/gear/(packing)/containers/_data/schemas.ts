import { ContainerType } from "@/generated/prisma/enums";
import { z } from "zod";

import { itemArchiveFields } from "@/lib/domains/places/schemas";
import { itemImagesSchema } from "@/lib/item-images";

export const createContainerSchema = z.object({
	name: z.string(),
	/** The brand as typed, its product line and color; cleared fields come through as null. */
	brand: z.string().nullish(),
	line: z.string().nullish(),
	color: z.string().nullish(),
	type: z.enum([ContainerType.Clothes, ContainerType.Essentials]),
	quantity: z.number().int().min(1).max(999).optional(),
	images: itemImagesSchema.optional(),
	...itemArchiveFields,
});

export const editContainerSchema = z.object({
	name: z.string().optional(),
	/** The brand as typed, its product line and color; cleared fields come through as null. */
	brand: z.string().nullish(),
	line: z.string().nullish(),
	color: z.string().nullish(),
	type: z.enum([ContainerType.Clothes, ContainerType.Essentials]).optional(),
	quantity: z.number().int().min(1).max(999).optional(),
	images: itemImagesSchema.optional(),
	...itemArchiveFields,
});

export const scanContainerImageSchema = z.object({
	imageKey: z.string(),
});

/**
 * Drag-to-reorder a container. The client (controlled @dnd-kit board) computes the
 * new lexorank from the container's final neighbours and sends it directly.
 */
export const changeContainerOrderSchema = z.object({
	order: z.string(),
});

export type CreateContainerInput = z.infer<typeof createContainerSchema>;
export type EditContainerInput = z.infer<typeof editContainerSchema>;
export type ScanContainerImageInput = z.infer<typeof scanContainerImageSchema>;

/** What the LLM scan returns to prefill the create form. All fields optional. */
export interface ContainerScanSuggestion {
	name?: string;
	type?: string;
}
