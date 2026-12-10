import { cache } from "react";

import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";

/**
 * Loads every electronic for the current user, sorted by the manual lexorank
 * order, with the denormalized brand. What it goes with comes from its item's set.
 */
export const getAllElectronics = cache(async () => {
	const user = await getCurrentUserSafe();
	return prisma.electronic.findMany({
		// Honor the user's manual order (lexorank), set via drag-to-reorder.
		orderBy: { order: "asc" },
		where: { userId: user.id },
		include: {
			brand: true,
			...itemImagesInclude,
			ports: { orderBy: { position: "asc" } },
			serials: { orderBy: { position: "asc" } },
			orders: { orderBy: [{ orderedAt: "asc" }, { id: "asc" }] },
			// How it's tracked: kept, or used up and restocked from Stock.
			item: { select: { id: true, nature: true } },
		},
	});
});
