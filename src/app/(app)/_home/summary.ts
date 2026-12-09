import "server-only";

import { BathroomNature, BathroomUnitState } from "@/generated/prisma/enums";
import { startOfToday } from "date-fns";

import { purchasedBatch } from "@/app/(app)/orders/_data/includes";
import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";
import { orderKey } from "@/lib/orders";

/**
 * Everything the home page shows, in one round of parallel reads: the trip that's
 * next (or under way) with its packing progress, and per app a count plus what
 * needs attention.
 */
export async function getHomeSummary() {
	const user = await getCurrentUserSafe();
	const userId = user.id;
	const today = startOfToday();

	const [nextTrip, upcomingTrips, pieces, outfits, gear, products, outOfStock, toWash, electronics, gearItems, homeItems, documents] = await Promise.all([
		prisma.trip.findFirst({
			where: { userId, end: { gte: today } },
			orderBy: { start: "asc" },
			select: { id: true, name: true, start: true, end: true, mode: true },
		}),
		prisma.trip.count({ where: { userId, end: { gte: today } } }),
		prisma.clothing.aggregate({ where: { userId }, _sum: { quantity: true }, _count: true }),
		prisma.outfit.count({ where: { userId } }),
		Promise.all([prisma.luggage.count({ where: { userId } }), prisma.container.count({ where: { userId } })]),
		prisma.bathroomProduct.count({ where: { userId } }),
		// Consumable variants with nothing left on the shelf, open or sealed, as the
		// Stock tab counts them: refills stand in for a bottle, and aren't counted
		// on their own while the product has a bottle to refill.
		prisma.bathroomVariant.count({
			where: {
				isRefill: false,
				product: {
					userId,
					nature: BathroomNature.Consumable,
					archivedAt: null,
					variants: { none: { isRefill: true, units: { some: { state: BathroomUnitState.InStock } } } },
				},
				units: { none: { state: { in: [BathroomUnitState.InStock, BathroomUnitState.Open] } } },
			},
		}),
		prisma.bathroomUnit.count({ where: { userId, state: BathroomUnitState.Dirty } }),
		prisma.electronic.count({ where: { userId } }),
		prisma.gear.count({ where: { userId } }),
		// Parts (a desktop, a filter) count with their piece, as Home lists them.
		prisma.furniture.count({ where: { userId, forId: null } }),
		prisma.document.count({ where: { userId } }),
	]);

	const [progress, orders] = await Promise.all([nextTrip ? getPackingProgress(nextTrip.id) : null, getOrderCounts(userId)]);

	return {
		username: user.username,
		nextTrip: nextTrip && progress ? { ...nextTrip, ...progress } : null,
		counts: {
			closet: { pieces: pieces._sum.quantity ?? pieces._count, outfits, gear: gear[0] + gear[1] },
			bathroom: { products, outOfStock, toWash },
			electronics,
			gearItems,
			homeItems,
			documents,
			orders,
			trips: upcomingTrips,
		},
	};
}

/** How much of a trip is packed: clothing and essentials, item by item. */
async function getPackingProgress(tripId: string) {
	const [clothing, clothingPacked, essentials, essentialsPacked] = await Promise.all([
		prisma.clothingProvision.count({ where: { tripId } }),
		prisma.clothingProvision.count({ where: { tripId, packed: true } }),
		prisma.essentialProvision.count({ where: { tripId } }),
		prisma.essentialProvision.count({ where: { tripId, packed: true } }),
	]);
	return { items: clothing + essentials, packed: clothingPacked + essentialsPacked };
}

/**
 * How many orders there are, grouped the way the Orders app groups them, and what
 * this year's came to in each currency.
 */
async function getOrderCounts(userId: string) {
	const fields = { id: true, retailer: true, orderNumber: true, quantity: true, unitPriceCents: true, currency: true } as const;
	const select = { ...fields, orderedAt: true } as const;
	const lineSets = await Promise.all([
		prisma.clothingOrder.findMany({ where: { clothing: { userId } }, select }),
		prisma.electronicOrder.findMany({ where: { electronic: { userId } }, select }),
		prisma.gearOrder.findMany({ where: { gear: { userId } }, select }),
		prisma.furnitureOrder.findMany({ where: { furniture: { userId } }, select }),
		prisma.bathroomBatch
			.findMany({ where: { userId, ...purchasedBatch }, select: { ...fields, acquiredAt: true } })
			.then((batches) => batches.map(({ acquiredAt, ...b }) => ({ ...b, orderedAt: acquiredAt }))),
	]);
	const year = new Date().getUTCFullYear();
	const keys = new Set<string>();
	const thisYear: Record<string, number> = {};
	for (const line of lineSets.flat()) {
		keys.add(orderKey(line) ?? line.id);
		if (line.unitPriceCents != null && line.orderedAt?.getUTCFullYear() === year)
			thisYear[line.currency] = (thisYear[line.currency] ?? 0) + line.unitPriceCents * line.quantity;
	}
	return { count: keys.size, year, thisYear };
}

export type HomeSummary = Awaited<ReturnType<typeof getHomeSummary>>;
