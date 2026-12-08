import "server-only";

import { BathroomNature, BathroomUnitState } from "@/generated/prisma/enums";
import { startOfToday } from "date-fns";

import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";

/**
 * Everything the home page shows, in one round of parallel reads: the trip that's
 * next (or under way) with its packing progress, and per app a count plus what
 * needs attention.
 */
export async function getHomeSummary() {
	const user = await getCurrentUserSafe();
	const userId = user.id;
	const today = startOfToday();

	const [nextTrip, upcomingTrips, pieces, outfits, gear, products, outOfStock, toWash, electronics, gearItems, documents] = await Promise.all([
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
		// Consumable variants with nothing left on the shelf.
		prisma.bathroomVariant.count({
			where: {
				product: { userId, nature: BathroomNature.Consumable },
				units: { none: { state: BathroomUnitState.InStock } },
			},
		}),
		prisma.bathroomUnit.count({ where: { userId, state: BathroomUnitState.Dirty } }),
		prisma.electronic.count({ where: { userId } }),
		prisma.gear.count({ where: { userId } }),
		prisma.document.count({ where: { userId } }),
	]);

	const progress = nextTrip ? await getPackingProgress(nextTrip.id) : null;

	return {
		username: user.username,
		nextTrip: nextTrip && progress ? { ...nextTrip, ...progress } : null,
		counts: {
			closet: { pieces: pieces._sum.quantity ?? pieces._count, outfits, gear: gear[0] + gear[1] },
			bathroom: { products, outOfStock, toWash },
			electronics,
			gearItems,
			documents,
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

export type HomeSummary = Awaited<ReturnType<typeof getHomeSummary>>;
