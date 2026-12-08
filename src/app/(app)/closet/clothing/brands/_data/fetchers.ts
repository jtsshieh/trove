import { cache } from "react";

import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";
import { sortByName } from "@/lib/sort";

export const getAllBrands = cache(async () => {
	const user = await getCurrentUserSafe();
	return sortByName(
		await prisma.brand.findMany({
			where: { userId: user.id },
		}),
	);
});
