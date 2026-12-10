import { cache } from "react";

import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";

import { getAllBathroomProducts } from "@/app/(app)/bathroom/_data/fetchers";
import { getAllDocuments } from "@/app/(app)/documents/_data/fetchers";
import { getAllElectronics } from "@/app/(app)/electronics/_data/fetchers";
import { getAllGear } from "@/app/(app)/gear/_data/fetchers";

import { buildEssentialCatalog } from "../../[tripId]/_data/essential-catalog";
import { essentialItemInclude } from "../../[tripId]/_data/essential-item";
import { getTravelBottles } from "../../[tripId]/_data/travel-bottles";

/**
 * Reusable Essential-group templates, ordered by lexorank, with their polymorphic
 * items resolved (each item carries its bathroom variant / electronic / document / gear so
 * a card can display it via `resolveEssentialItem`).
 */
export const getAllEssentialGroups = cache(async () => {
	const user = await getCurrentUserSafe();
	return prisma.essentialGroup.findMany({
		where: { userId: user.id },
		orderBy: { order: "asc" },
		include: {
			items: {
				orderBy: { order: "asc" },
				include: essentialItemInclude,
			},
		},
	});
});

/**
 * The flattened item catalog the group dialogs pick from: every bathroom variant,
 * electronic, document and gear item the user owns, normalized to `{ kind, itemId, name,
 * imageKey }` picks and grouped by app.
 */
export const getEssentialItemCatalog = cache(async () => {
	const [bathroom, electronics, documents, gear] = await Promise.all([getAllBathroomProducts(), getAllElectronics(), getAllDocuments(), getAllGear()]);
	return buildEssentialCatalog(bathroom, electronics, documents, gear);
});

/** The templates page reads the groups, the item catalog and the travel bottles (for decanting) in one shot. */
export const getTemplatesPageData = cache(async () => {
	const [groups, catalog, bottles] = await Promise.all([getAllEssentialGroups(), getEssentialItemCatalog(), getTravelBottles()]);
	return { groups, catalog, bottles };
});

export type TemplatesPageData = Awaited<ReturnType<typeof getTemplatesPageData>>;
