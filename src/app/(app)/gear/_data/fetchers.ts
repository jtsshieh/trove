import { cache } from "react";

import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";

/** Every gear item of the current user, in their manual (lexorank) order, with photos and orders. */
export const getAllGear = cache(async () => {
	const user = await getCurrentUserSafe();
	return prisma.gear.findMany({
		orderBy: { order: "asc" },
		where: { userId: user.id },
		include: {
			...itemImagesInclude,
			orders: { orderBy: [{ orderedAt: "asc" }, { id: "asc" }] },
			// How it's tracked: kept, or used up and restocked from Stock.
			item: { select: { id: true, nature: true } },
		},
	});
});
