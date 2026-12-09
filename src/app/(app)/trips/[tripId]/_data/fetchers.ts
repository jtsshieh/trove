import { cache } from "react";

import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";

import { getCurrentUserSafe } from "@/lib/auth";

import { essentialItemInclude } from "./essential-item";

export const getAllTrips = cache(async () => {
	const currentUser = await getCurrentUserSafe();

	return prisma.trip.findMany({
		orderBy: { start: "asc" },
		where: {
			userId: currentUser.id,
		},
	});
});

export const getTrip = cache(async (tripId: string) => {
	const currentUser = await getCurrentUserSafe();

	return prisma.trip.findUnique({
		where: {
			id: tripId,
			userId: currentUser.id,
		},
	});
});

/**
 * A lightweight, picture-forward payload for the trip overview tab: per-area
 * provision counts with packed tallies, plus the day-by-day clothing/essential
 * roster (with thumbnails) so the dashboard can render a day-at-a-glance without
 * pulling the entire board.
 */
export const getTripOverview = cache(async (tripId: string) => {
	const currentUser = await getCurrentUserSafe();

	return prisma.trip.findUnique({
		where: { id: tripId, userId: currentUser.id },
		include: {
			clothingProvisions: {
				orderBy: [{ section: "asc" }, { day: "asc" }, { dayOrder: "asc" }],
				include: { clothing: { include: itemImagesInclude } },
			},
			essentialProvisions: {
				orderBy: [{ section: "asc" }, { day: "asc" }, { dayOrder: "asc" }],
				include: essentialItemInclude,
			},
			containerProvisions: {
				orderBy: { container: { order: "asc" } },
				include: {
					container: { select: { name: true, brandName: true, line: true, type: true, ...itemImagesInclude } },
					clothingProvisions: { select: { packed: true } },
					essentialProvisions: { select: { packed: true } },
				},
			},
			luggageProvisions: {
				orderBy: { luggage: { order: "asc" } },
				include: {
					luggage: { select: { name: true, brandName: true, line: true, ...itemImagesInclude } },
					containerProvisions: { select: { packed: true } },
				},
			},
			dayNotes: true,
		},
	});
});

export type TripOverview = NonNullable<Awaited<ReturnType<typeof getTripOverview>>>;

export const getFullTrip = cache(async (tripId: string) => {
	const currentUser = await getCurrentUserSafe();

	return prisma.trip.findUnique({
		where: { id: tripId, userId: currentUser.id },
		include: {
			clothingProvisions: {
				include: {
					clothing: { include: itemImagesInclude },
					containerProvision: {
						include: {
							container: { include: itemImagesInclude },
							luggageProvision: { include: { luggage: { include: itemImagesInclude } } },
						},
					},
				},
			},
			essentialProvisions: {
				include: {
					...essentialItemInclude,
					containerProvision: {
						include: {
							container: { include: itemImagesInclude },
							luggageProvision: { include: { luggage: { include: itemImagesInclude } } },
						},
					},
				},
			},
			containerProvisions: {
				include: {
					container: { include: itemImagesInclude },
					luggageProvision: { include: { luggage: { include: itemImagesInclude } } },

					essentialProvisions: { include: essentialItemInclude },
					clothingProvisions: { include: { clothing: { include: itemImagesInclude } } },
				},
			},
			luggageProvisions: {
				include: {
					luggage: { include: itemImagesInclude },

					containerProvisions: {
						include: {
							container: { include: itemImagesInclude },
							essentialProvisions: { include: essentialItemInclude },
							clothingProvisions: { include: { clothing: { include: itemImagesInclude } } },
						},
					},
				},
			},
		},
	});
});
