import { cache } from "react";

import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";
import { sortByName } from "@/lib/sort";

import { UNPLACED, type VariantStock } from "@/lib/domains/supplies/schemas";
import { KIND_META as ELECTRONIC_KINDS } from "@/app/(app)/electronics/kinds";
import { KIND_META as GEAR_KINDS } from "@/app/(app)/gear/kinds";
import { KIND_META as HOME_KINDS } from "@/app/(app)/home/kinds";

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

	const [products, stockByVariant] = await Promise.all([
		prisma.bathroomProduct.findMany({
			where: { userId: user.id },
			// Honor the user's manual catalog order (lexorank), set via drag-to-reorder.
			orderBy: { order: "asc" },
			include: {
				item: { select: { id: true, nature: true, variants: { orderBy: { order: "asc" } }, homes: { select: { placeId: true, stockPlaceId: true } } } },
				brand: { select: { logoKey: true } },
				...itemImagesInclude,
				// What it goes with, and what goes with it (a toothbrush and its case and dock).
				forProduct: { select: forSelect },
				accessories: { select: forSelect, orderBy: { order: "asc" } },
			},
		}),
		variantStocks(user.id),
	]);

	// Sizes and how it's tracked live on the shared item; the catalog reads them flat.
	return products.map(({ item, ...product }) => ({
		...product,
		nature: item?.nature ?? "Consumable",
		itemId: item?.id ?? product.id,
		homes: item?.homes ?? [],
		variants: (item?.variants ?? []).map((variant) => ({
			...variant,
			stock: stockByVariant.get(variant.id) ?? emptyStock(),
		})),
	}));
});

/**
 * Every variant's stock, from one pass over the units: on hand by state, overall
 * and per place, plus the places each has run out at (its used-up units' last place).
 */
async function variantStocks(userId: string) {
	const [grouped, gone] = await Promise.all([
		// The units still owned (Gone ones are history), grouped by variant, state and place.
		prisma.itemUnit.groupBy({
			by: ["variantId", "state", "placeId"],
			// One put on a device (a screen protector) is with the device, not in stock.
			where: { userId, state: { not: "Gone" }, onItemId: null },
			_count: { _all: true },
		}),
		// Where each variant was used up, for the places it has since run out at.
		prisma.itemUnit.groupBy({
			by: ["variantId", "placeId"],
			where: { userId, state: "Gone", placeId: { not: null } },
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

	return stockByVariant;
}

function emptyStock(): VariantStock {
	return { onHand: 0, inStock: 0, open: 0, inUse: 0, dirty: 0, byPlace: {}, ranOutAt: [] };
}

/**
 * Every supply the Inventory tabs track, from any app: Bathroom's products, and
 * the items elsewhere that are used up or laundered (a duvet cover in Home), drawn
 * in the same shape so Laundry and the Board treat them alike. `app` says which
 * app keeps each one.
 */
export const getAllSupplies = cache(async () => {
	const user = await getCurrentUserSafe();
	const [bathroom, items, stockByVariant] = await Promise.all([
		getAllBathroomProducts(),
		prisma.item.findMany({
			where: { userId: user.id, nature: { not: "Durable" }, bathroomProductId: null },
			include: {
				furniture: { include: itemImagesInclude },
				gear: { include: itemImagesInclude },
				electronic: { include: { ...itemImagesInclude, brand: { select: { logoKey: true } } } },
				variants: { orderBy: { order: "asc" } },
				homes: { select: { placeId: true, stockPlaceId: true } },
			},
		}),
		variantStocks(user.id),
	]);
	const others = items.flatMap(({ furniture, gear, electronic, variants, homes, ...item }) => {
		const source = furniture ?? gear ?? electronic;
		if (!source) return [];
		return [
			{
				id: source.id,
				name: source.name,
				line: source.line,
				scent: null,
				form: null,
				sizeUnit: null,
				notes: source.notes,
				order: source.order,
				// Its kind as its own app names it ("Screen protector", "Care product").
				typeName: furniture ? HOME_KINDS[furniture.kind].label : gear ? GEAR_KINDS[gear.kind].label : ELECTRONIC_KINDS[electronic!.kind].label,
				typeId: null,
				brandName: source.brandName,
				brandId: null,
				brand: electronic?.brand ?? null,
				archivedAt: source.archivedAt,
				userId: user.id,
				forId: null,
				images: source.images,
				nature: item.nature,
				itemId: item.id,
				homes,
				app: furniture ? ("home" as const) : gear ? ("gear" as const) : ("electronics" as const),
				kind: source.kind,
				variants: variants.map((variant) => ({ ...variant, stock: stockByVariant.get(variant.id) ?? emptyStock() })),
			},
		];
	});
	return [...bathroom.map((p) => ({ ...p, app: "bathroom" as const, kind: null })), ...others];
});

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
	const units = await prisma.itemUnit.findMany({
		where: { userId: user.id, state: { not: "Gone" }, variant: { item: { bathroomProductId: { not: null } } } },
		orderBy: [{ checkedOutAt: "desc" }, { id: "asc" }],
		include: { variant: { include: { item: { include: { bathroomProduct: true } } } }, trip: { select: { name: true, end: true } } },
	});
	return units.map(({ variant: { item, ...variant }, ...unit }) => ({
		...unit,
		variant: { ...variant, product: { ...item.bathroomProduct!, nature: item.nature } },
	}));
});

/** The user's acquisitions, newest first, each carrying its variant + product. */
export const getAllBathroomBatches = cache(async () => {
	const user = await getCurrentUserSafe();
	const batches = await prisma.itemBatch.findMany({
		where: { userId: user.id, variant: { item: { bathroomProductId: { not: null } } } },
		orderBy: { acquiredAt: "desc" },
		include: { variant: { include: { item: { include: { bathroomProduct: true } } } } },
	});
	return batches.map(({ variant: { item, ...variant }, ...batch }) => ({ ...batch, variant: { ...variant, product: item.bathroomProduct! } }));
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
