import { cache } from "react";

import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";
import { sortByName } from "@/lib/sort";

import { UNPLACED, type VariantStock } from "./schemas";

/**
 * Server-side reads for the bathroom domain. Each is `cache()`d (request-scoped
 * dedupe) and scoped to the authenticated user, matching the essentials fetchers.
 */

/** Enough of a linked product to name it. */
const forSelect = { id: true, name: true, line: true, scent: true, brandName: true } as const;

/**
 * All of the user's products (with ordered variants) plus a per-variant on-hand
 * breakdown. On-hand = units that aren't Gone; the breakdown counts InStock / Open
 * / InUse / Dirty, overall and per place, so the catalog and Stock tab can show
 * stock and low-stock badges without a second query.
 */
export const getAllBathroomProducts = cache(async () => {
	const user = await getCurrentUserSafe();

	const [products, grouped, gone] = await Promise.all([
		prisma.bathroomProduct.findMany({
			where: { userId: user.id },
			// Honor the user's manual catalog order (lexorank), set via drag-to-reorder.
			orderBy: { order: "asc" },
			include: {
				variants: { orderBy: { order: "asc" } },
				brand: { select: { logoKey: true } },
				...itemImagesInclude,
				// What it goes with, and what goes with it (a toothbrush and its case and dock).
				forProduct: { select: forSelect },
				accessories: { select: forSelect, orderBy: { order: "asc" } },
			},
		}),
		// One pass over the units still owned (Gone ones are history), grouped by
		// variant, state and place, so per-variant stock takes no further queries.
		prisma.bathroomUnit.groupBy({
			by: ["variantId", "state", "placeId"],
			where: { userId: user.id, state: { not: "Gone" } },
			_count: { _all: true },
		}),
		// Where each variant was used up, for the places it has since run out at.
		prisma.bathroomUnit.groupBy({
			by: ["variantId", "placeId"],
			where: { userId: user.id, state: "Gone", placeId: { not: null } },
		}),
	]);

	const stockByVariant = new Map<string, VariantStock>();
	for (const row of grouped) {
		const entry = stockByVariant.get(row.variantId) ?? emptyStock();
		const count = row._count._all;
		const place = (entry.byPlace[row.placeId ?? UNPLACED] ??= { onHand: 0, inStock: 0, open: 0, inUse: 0 });
		entry.onHand += count;
		place.onHand += count;
		if (row.state === "Dirty") entry.dirty += count;
		else {
			const key = row.state === "InStock" ? "inStock" : row.state === "Open" ? "open" : "inUse";
			entry[key] += count;
			place[key] += count;
		}
		stockByVariant.set(row.variantId, entry);
	}
	for (const row of gone) {
		const entry = stockByVariant.get(row.variantId) ?? emptyStock();
		if (row.placeId && !entry.byPlace[row.placeId]) entry.ranOutAt.push(row.placeId);
		stockByVariant.set(row.variantId, entry);
	}

	return products.map((product) => ({
		...product,
		variants: product.variants.map((variant) => ({
			...variant,
			stock: stockByVariant.get(variant.id) ?? emptyStock(),
		})),
	}));
});

function emptyStock(): VariantStock {
	return { onHand: 0, inStock: 0, open: 0, inUse: 0, dirty: 0, byPlace: {}, ranOutAt: [] };
}

export const getAllBathroomTypes = cache(async () => {
	const user = await getCurrentUserSafe();
	return sortByName(
		await prisma.bathroomType.findMany({
			where: { userId: user.id },
		}),
	);
});

/**
 * The user's units, newest checkout first, each carrying its variant + product and
 * the trip it's out on, so Inventory's Out tab can list what went on a trip. Gone
 * units are excluded: they're history, which the History tab reads on its own.
 */
export const getAllBathroomUnits = cache(async () => {
	const user = await getCurrentUserSafe();
	return prisma.bathroomUnit.findMany({
		where: { userId: user.id, state: { not: "Gone" } },
		orderBy: [{ checkedOutAt: "desc" }, { id: "asc" }],
		include: { variant: { include: { product: true } }, trip: { select: { name: true, end: true } } },
	});
});

/** The user's acquisitions, newest first, each carrying its variant + product. */
export const getAllBathroomBatches = cache(async () => {
	const user = await getCurrentUserSafe();
	return prisma.bathroomBatch.findMany({
		where: { userId: user.id },
		orderBy: { acquiredAt: "desc" },
		include: { variant: { include: { product: true } } },
	});
});

/** Just enough of each product and type to tell which catalog tabs have something in them. */
export const getBathroomTabData = cache(async () => {
	const user = await getCurrentUserSafe();
	const [products, types] = await Promise.all([
		prisma.bathroomProduct.findMany({ where: { userId: user.id }, select: { id: true, typeName: true, forId: true, archivedAt: true } }),
		prisma.bathroomType.findMany({ where: { userId: user.id }, select: { name: true, category: true } }),
	]);
	return { products, types };
});
