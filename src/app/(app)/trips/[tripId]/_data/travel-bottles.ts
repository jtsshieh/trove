import { cache } from "react";

import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";

/**
 * The user's travel bottles a toiletry can be decanted into (Gear › Containers,
 * type Bottle): for a trip's essentials board and a template's editor alike.
 */
export const getTravelBottles = cache(async () => {
	const user = await getCurrentUserSafe();
	return prisma.container.findMany({
		where: { userId: user.id, type: "Bottle", archivedAt: null },
		orderBy: [{ capacityMl: "asc" }, { order: "asc" }],
		select: { id: true, name: true, line: true, brandName: true, capacityMl: true, style: true, holds: true, quantity: true },
	});
});
