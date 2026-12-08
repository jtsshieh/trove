import { cache } from "react";

import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";

import { essentialItemInclude } from "../../../_data/essential-item";

/**
 * The full luggage packing board for a trip: every suitcase (luggage provision)
 * ordered by catalog order, each with its assigned containers (container
 * provisions) and their `packed` state. The screen derives per-bag and overall
 * progress from this single normalized payload. Null when the trip isn't owned.
 */
export const getLuggagePackingBoard = cache(async (tripId: string) => {
	const currentUser = await getCurrentUserSafe();

	return prisma.trip.findUnique({
		where: { id: tripId, userId: currentUser.id },
		include: {
			luggageProvisions: {
				orderBy: [{ tripOrder: "asc" }, { luggage: { order: "asc" } }],
				include: {
					containerProvisions: {
						include: {
							clothingProvisions: true,
							essentialProvisions: true,
							container: { include: itemImagesInclude },
						},
					},
					// Direct ("containerless") items packed straight into this suitcase.
					clothingProvisions: {
						include: { clothing: { include: itemImagesInclude } },
						orderBy: { luggageOrder: "asc" },
					},
					essentialProvisions: {
						include: essentialItemInclude,
						orderBy: { luggageOrder: "asc" },
					},
					luggage: { include: itemImagesInclude },
				},
			},
			containerProvisions: {
				orderBy: { container: { order: "asc" } },
				include: { container: { include: itemImagesInclude } },
			},
		},
	});
});

export type LuggagePackingBoard = NonNullable<Awaited<ReturnType<typeof getLuggagePackingBoard>>>;
