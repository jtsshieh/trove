import { cache } from "react";

import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";
import type { Prisma } from "@/generated/prisma/client";
import { getCurrentUserSafe } from "@/lib/auth";

/** A container as its list and editor show it: its photos and the orders it came from. */
export const containerListInclude = {
	...itemImagesInclude,
	orders: { orderBy: [{ orderedAt: "asc" }, { id: "asc" }] },
} as const satisfies Prisma.ContainerInclude;

export const getAllContainers = cache(async () => {
	const currentUser = await getCurrentUserSafe();

	return prisma.container.findMany({
		where: {
			userId: currentUser.id,
		},
		orderBy: {
			order: "asc",
		},
		include: containerListInclude,
	});
});
