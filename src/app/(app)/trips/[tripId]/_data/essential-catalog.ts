// The shared item catalog for the Essentials layer. Both the trip board's add-picker
// and the template group dialogs offer the same flattened pick-lists — one per
// app — built from the bathroom / electronics / documents / gear reads. A pick is the
// (kind, itemId) pair the polymorphic create-data needs, plus display fields.

import type { EssentialKind } from "@/generated/prisma/enums";

import type { getAllBathroomProducts } from "@/app/(app)/bathroom/_data/fetchers";
import type { getAllDocuments } from "@/app/(app)/documents/_data/fetchers";
import type { getAllElectronics } from "@/app/(app)/electronics/_data/fetchers";
import type { getAllGear } from "@/app/(app)/gear/_data/fetchers";
import { generateGearName } from "@/lib/gear-tile";
import { generateBathroomName, variantLabel } from "@/lib/generate-bathroom-name";
import { primaryImageKey } from "@/lib/item-images";

/** One offerable item — the polymorphic FK pair plus how to display it. */
export interface EssentialItemPickOption {
	/** Stable React/select key, unique across all apps. */
	key: string;
	kind: EssentialKind;
	itemId: string;
	name: string;
	imageKey: string | null;
}

/** The flattened pick-lists, one per app. */
export interface EssentialItemCatalog {
	bathroom: EssentialItemPickOption[];
	electronic: EssentialItemPickOption[];
	document: EssentialItemPickOption[];
	gear: EssentialItemPickOption[];
}

type BathroomProducts = Awaited<ReturnType<typeof getAllBathroomProducts>>;
type Electronics = Awaited<ReturnType<typeof getAllElectronics>>;
type Documents = Awaited<ReturnType<typeof getAllDocuments>>;
type GearItems = Awaited<ReturnType<typeof getAllGear>>;

/** A pick's stable key — namespaced by kind so ids never collide across apps. */
export function pickKey(kind: EssentialKind, itemId: string): string {
	return `${kind}:${itemId}`;
}

/**
 * Flatten the app reads into pick-lists. Bathroom offers each VARIANT (the
 * provisionable unit), labeled "Product · Variant"; electronics, documents and gear offer
 * the row itself.
 */
export function buildEssentialCatalog(bathroom: BathroomProducts, electronics: Electronics, documents: Documents, gear: GearItems): EssentialItemCatalog {
	const bathroomPicks: EssentialItemPickOption[] = [];
	for (const product of bathroom) {
		for (const variant of product.variants) {
			bathroomPicks.push({
				key: pickKey("Bathroom", variant.id),
				kind: "Bathroom",
				itemId: variant.id,
				name: [generateBathroomName(product), variantLabel(variant)].filter(Boolean).join(" · "),
				imageKey: primaryImageKey(product),
			});
		}
	}

	const electronicPicks: EssentialItemPickOption[] = electronics.map((e) => ({
		key: pickKey("Electronic", e.id),
		kind: "Electronic",
		itemId: e.id,
		name: e.name,
		imageKey: primaryImageKey(e),
	}));

	const documentPicks: EssentialItemPickOption[] = documents.map((d) => ({
		key: pickKey("Document", d.id),
		kind: "Document",
		itemId: d.id,
		name: d.name,
		imageKey: null,
	}));

	const gearPicks: EssentialItemPickOption[] = gear.map((g) => ({
		key: pickKey("Gear", g.id),
		kind: "Gear",
		itemId: g.id,
		name: generateGearName(g),
		imageKey: primaryImageKey(g),
	}));

	return {
		bathroom: bathroomPicks,
		electronic: electronicPicks,
		document: documentPicks,
		gear: gearPicks,
	};
}
