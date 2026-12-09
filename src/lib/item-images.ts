import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";

/**
 * An item's photos, in order. Every item type with photos (clothing, luggage,
 * containers, electronics, bathroom products) has the same `images` relation, so
 * this one include works for all of them. Include it wherever an item is loaded
 * for display: the first photo is the primary one every tile, card and board shows.
 */
export const itemImagesInclude = {
	images: {
		orderBy: { position: "asc" },
		select: { key: true, label: true },
	},
} as const satisfies Prisma.ClothingInclude;

/** One photo of an item as the client sees it. */
export interface ItemImageRef {
	key: string;
	label: string | null;
}

/**
 * An item's whole photo set as forms send it: list order is display order (the
 * first is the primary). Sent in full on every save, never as a diff.
 */
export const itemImagesSchema = z
	.array(
		z.object({
			key: z.string().min(1),
			label: z.string().trim().max(40).nullish(),
		}),
	)
	.max(12);
export type ItemImageInput = z.infer<typeof itemImagesSchema>[number];

/** Anything loaded with {@link itemImagesInclude}. */
export interface WithImages {
	images: readonly ItemImageRef[];
}

/** The storage key of an item's primary (first) photo, if it has any. */
export function primaryImageKey(item: { images: readonly { key: string }[] }): string | null {
	return item.images[0]?.key ?? null;
}

/**
 * The photo to flip to from the primary: the one labeled "Back" if there is one,
 * otherwise the next photo (a side view or a close-up).
 */
export function secondaryImageKey(item: WithImages): string | null {
	const rest = item.images.slice(1);
	return (rest.find((img) => img.label?.trim().toLowerCase() === "back") ?? rest[0])?.key ?? null;
}

/** A clothing row loaded with its ordered photos. */
export type ClothingWithImages = Prisma.ClothingGetPayload<{ include: typeof itemImagesInclude }>;

/** An outfit's fallback cover: the primary photo of its first photographed piece. */
export function firstPieceImageKey(items: readonly { clothing: { images: readonly { key: string }[] } }[]): string | null {
	for (const item of items) {
		const key = primaryImageKey(item.clothing);
		if (key) return key;
	}
	return null;
}

/** Nested-create rows for a photo set, numbering positions from its list order. */
export function imageRows(images: readonly { key: string; label?: string | null }[]) {
	return images.map(({ key, label }, position) => ({ key, label: label?.trim() || null, position }));
}

/**
 * Prisma `images` write for a whole photo set sent by the client: on create a plain
 * nested create, on update a replace (the client always sends the full ordered set).
 */
export function imagesCreate(images: readonly { key: string; label?: string | null }[] | undefined) {
	return { create: imageRows(images ?? []) };
}
export function imagesReplace(images: readonly { key: string; label?: string | null }[]) {
	return { deleteMany: {}, create: imageRows(images) };
}

/** Gear rows loaded with their ordered photos. */
export type LuggageWithImages = Prisma.LuggageGetPayload<{ include: typeof itemImagesInclude }>;
export type ContainerWithImages = Prisma.ContainerGetPayload<{ include: typeof itemImagesInclude }>;
