import { cache } from "react";

import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";
import { getCurrentUserSafe } from "@/lib/auth";

export const getAllContainers = cache(async () => {
	const currentUser = await getCurrentUserSafe();

	return prisma.container.findMany({
		where: {
			userId: currentUser.id,
		},
		orderBy: {
			order: "asc",
		},
		include: itemImagesInclude,
	});
});
