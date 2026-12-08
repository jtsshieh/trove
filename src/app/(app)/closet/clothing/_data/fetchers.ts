import { cache } from "react";

import { prisma } from "@/lib/db.server";
import { itemImagesInclude } from "@/lib/item-images";
import { sortByName } from "@/lib/sort";

import { getCurrentUserSafe } from "@/lib/auth";

export const getAllClothes = cache(async () => {
	const currentUser = await getCurrentUserSafe();

	return prisma.clothing.findMany({
		where: { userId: currentUser.id },
		include: itemImagesInclude,
	});
});

export const getAllClothingTypesWithClothes = cache(async () => {
	const currentUser = await getCurrentUserSafe();

	return sortByName(
		await prisma.clothingType.findMany({
			where: { userId: currentUser.id },
			include: {
				clothes: {
					where: { userId: currentUser.id },
					// Manual wardrobe order drives the picture-forward grid + drag-reorder.
					orderBy: { order: "asc" },
					// Photos and the brand's mark for the shared tile; orders for the editor.
					include: {
						...itemImagesInclude,
						brand: { select: { logoKey: true } },
						orders: { orderBy: [{ orderedAt: "asc" }, { id: "asc" }] },
					},
				},
			},
		}),
	);
});

export const getAllClothingTypes = cache(async () => {
	const currentUser = await getCurrentUserSafe();
	return sortByName(
		await prisma.clothingType.findMany({
			where: { userId: currentUser.id },
		}),
	);
});
