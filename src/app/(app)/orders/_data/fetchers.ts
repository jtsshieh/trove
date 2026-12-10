import { cache } from "react";

import type { Prisma } from "@/generated/prisma/client";
import { ItemNature } from "@/generated/prisma/enums";
import { getCurrentUserSafe } from "@/lib/auth";
import { brandLogoSrc } from "@/lib/brand-logos";
import { prisma } from "@/lib/db.server";
import { orderKey } from "@/lib/orders";

import type { Order, OrderableItem, OrderGaps, OrderLine } from "./api";
import { bathroomProductInclude, clothingInclude, containerInclude, electronicInclude, furnitureInclude, gearInclude, purchasedBatch } from "./includes";

/**
 * Every order line across the apps, grouped into orders, newest first. Lines
 * with the same retailer and order number are one order; a line with no number
 * joins the same retailer's other lines from that day, as one store receipt.
 */
export const getOrders = cache(async (): Promise<Order[]> => {
	const { id: userId } = await getCurrentUserSafe();
	const [clothing, electronics, gear, containers, furniture, batches, brands] = await Promise.all([
		prisma.clothingOrder.findMany({ where: { clothing: { userId } }, include: { clothing: { include: clothingInclude } } }),
		prisma.electronicOrder.findMany({ where: { electronic: { userId } }, include: { electronic: { include: electronicInclude } } }),
		prisma.gearOrder.findMany({ where: { gear: { userId } }, include: { gear: { include: gearInclude } } }),
		prisma.containerOrder.findMany({ where: { container: { userId } }, include: { container: { include: containerInclude } } }),
		prisma.furnitureOrder.findMany({ where: { furniture: { userId } }, include: { furniture: { include: furnitureInclude } } }),
		// A supply's purchases are its batches, in whichever app keeps it.
		prisma.itemBatch.findMany({
			where: { userId, ...purchasedBatch },
			include: {
				variant: {
					include: {
						item: {
							include: {
								bathroomProduct: { include: bathroomProductInclude },
								electronic: { include: electronicInclude },
								gear: { include: gearInclude },
								furniture: { include: furnitureInclude },
							},
						},
					},
				},
			},
		}),
		prisma.brand.findMany({ where: { userId, logoKey: { not: null } }, select: { name: true, logoKey: true } }),
	]);

	const lines: OrderLine[] = [
		...clothing.map(({ clothing: item, clothingId: _, ...o }) => ({ ...o, app: "closet" as const, item })),
		...electronics.map(({ electronic: item, electronicId: _, ...o }) => ({ ...o, packSize: 1, app: "electronics" as const, item })),
		...gear.map(({ gear: item, gearId: _, ...o }) => ({ ...o, packSize: 1, app: "gear" as const, item })),
		...containers.map(({ container: item, containerId: _, ...o }) => ({ ...o, packSize: 1, app: "containers" as const, item })),
		...furniture.map(({ furniture: item, furnitureId: _, ...o }) => ({ ...o, packSize: 1, app: "home" as const, item })),
		...batches.flatMap((b): OrderLine[] => {
			const line = {
				id: b.id,
				retailer: b.retailer ?? "",
				orderNumber: b.orderNumber,
				orderedAt: b.acquiredAt,
				quantity: b.quantity,
				packSize: 1,
				unitPriceCents: b.unitPriceCents,
				listPriceCents: b.listPriceCents,
				currency: b.currency,
				batch: true,
			};
			const { item, ...variant } = b.variant;
			if (item.bathroomProduct) return [{ ...line, app: "bathroom", item: { ...variant, product: { ...item.bathroomProduct, nature: item.nature } } }];
			if (item.electronic) return [{ ...line, app: "electronics", item: item.electronic }];
			if (item.gear) return [{ ...line, app: "gear", item: item.gear }];
			if (item.furniture) return [{ ...line, app: "home", item: item.furniture }];
			return [];
		}),
	];

	const logoKeys = new Map(brands.map((b) => [normalize(b.name), b.logoKey]));
	const byKey = new Map<string, OrderLine[]>();
	for (const line of lines) {
		const key = orderKey(line) ?? `line~${line.app}~${line.id}`;
		byKey.set(key, [...(byKey.get(key) ?? []), line]);
	}

	return [...byKey]
		.map(([key, group]) => {
			const dates = group.flatMap((l) => (l.orderedAt ? [l.orderedAt] : []));
			const retailer = group[0].retailer;
			return {
				key,
				retailer,
				retailerLogo: retailerLogo(retailer, logoKeys),
				orderNumber: group[0].orderNumber,
				date: dates.length ? new Date(Math.min(...dates.map(Number))) : null,
				lines: group,
			};
		})
		.sort((a, b) => (b.date?.getTime() ?? -Infinity) - (a.date?.getTime() ?? -Infinity) || a.retailer.localeCompare(b.retailer));
});

const normalize = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * A retailer's mark: an uploaded brand logo or a built-in one, matched on the
 * name, then without ".com", then on its leading words, so "Apple Garden State
 * Plaza" and "Burton.com" find their brand's mark.
 */
function retailerLogo(retailer: string, logoKeys: Map<string, string | null>): string | null {
	const words = normalize(retailer)
		.replace(/\.com$/, "")
		.split(" ");
	for (let n = words.length; n > 0; n--) {
		const name = words.slice(0, n).join(" ");
		const src = brandLogoSrc({ name, logoKey: logoKeys.get(name) });
		if (src) return src;
	}
	return null;
}

/**
 * Owned items with no purchase record. Archived items are left out (they're no
 * longer owned). A consumable counts as recorded once it has any batch, since its
 * units come and go; anything else needs an order line, or a batch with a
 * retailer or order number.
 */
export const getOrderGaps = cache(async (): Promise<OrderGaps> => {
	// No batch bought from anywhere, and for a consumable, no batch at all.
	const unbought = {
		variants: { none: { batches: { some: purchasedBatch } } },
		NOT: { nature: ItemNature.Consumable, variants: { some: { batches: { some: {} } } } },
	} satisfies Prisma.ItemWhereInput;
	const { id: userId } = await getCurrentUserSafe();
	const owned = { userId, archivedAt: null };
	const [closet, electronics, gear, containers, home, bathroom, luggage, documents] = await Promise.all([
		prisma.clothing.findMany({ where: { ...owned, orders: { none: {} } }, include: clothingInclude, orderBy: { order: "asc" } }),
		prisma.electronic.findMany({ where: { ...owned, orders: { none: {} }, item: unbought }, include: electronicInclude, orderBy: { order: "asc" } }),
		prisma.gear.findMany({ where: { ...owned, orders: { none: {} }, item: unbought }, include: gearInclude, orderBy: { order: "asc" } }),
		prisma.container.findMany({ where: { ...owned, orders: { none: {} } }, include: containerInclude, orderBy: { order: "asc" } }),
		prisma.furniture.findMany({ where: { ...owned, orders: { none: {} }, item: unbought }, include: furnitureInclude, orderBy: { order: "asc" } }),
		prisma.bathroomProduct
			.findMany({
				where: { ...owned, item: unbought },
				include: { ...bathroomProductInclude, item: { select: { nature: true, variants: { orderBy: { order: "asc" } } } } },
				orderBy: { order: "asc" },
			})
			.then((products) => products.map(({ item, ...product }) => ({ ...product, nature: item!.nature, variants: item!.variants }))),
		prisma.luggage.count({ where: owned }),
		prisma.document.count({ where: owned }),
	]);
	return { closet, electronics, gear, containers, home, bathroom, untracked: { luggage, documents } };
});

/** Everything an order line can be added for: owned items in the apps that keep orders, in each app's order. */
export const getOrderableItems = cache(async (): Promise<OrderableItem[]> => {
	const { id: userId } = await getCurrentUserSafe();
	const owned = { userId, archivedAt: null };
	const [closet, electronics, gear, containers, home] = await Promise.all([
		prisma.clothing.findMany({ where: owned, include: clothingInclude, orderBy: { order: "asc" } }),
		prisma.electronic.findMany({ where: owned, include: electronicInclude, orderBy: { order: "asc" } }),
		prisma.gear.findMany({ where: owned, include: gearInclude, orderBy: { order: "asc" } }),
		prisma.container.findMany({ where: owned, include: containerInclude, orderBy: { order: "asc" } }),
		prisma.furniture.findMany({ where: owned, include: furnitureInclude, orderBy: { order: "asc" } }),
	]);
	return [
		...closet.map((item) => ({ app: "closet" as const, item })),
		...electronics.map((item) => ({ app: "electronics" as const, item })),
		...gear.map((item) => ({ app: "gear" as const, item })),
		...containers.map((item) => ({ app: "containers" as const, item })),
		...home.map((item) => ({ app: "home" as const, item })),
	];
});
