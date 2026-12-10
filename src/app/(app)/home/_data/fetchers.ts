import { cache } from "react";

import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";

/** Every Home item of the current user, in their manual (lexorank) order, with photos and orders. */
export const getAllFurniture = cache(async () => {
	const user = await getCurrentUserSafe();
	return prisma.furniture.findMany({
		orderBy: { order: "asc" },
		where: { userId: user.id },
		include: {
			...itemImagesInclude,
			orders: { orderBy: [{ orderedAt: "asc" }, { id: "asc" }] },
			// What it goes with, and what goes with it (a desk frame, its desktop and cable tray).
			forPiece: { select: { id: true, name: true, line: true, brandName: true } },
			accessories: { select: { id: true, name: true, line: true, brandName: true }, orderBy: { order: "asc" } },
			// How it's tracked: kept, or through the wash on Laundry.
			item: { select: { id: true, nature: true } },
		},
	});
});

/** Just enough of each item to tell which of Home's tabs have something in them. */
export const getHomeTabItems = cache(async () => {
	const user = await getCurrentUserSafe();
	return prisma.furniture.findMany({ where: { userId: user.id }, select: { kind: true, forId: true, archivedAt: true } });
});
