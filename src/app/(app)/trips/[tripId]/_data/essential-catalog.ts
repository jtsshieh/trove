// The shared item catalog for the Essentials layer. Both the trip board's add-picker
// and the template group dialogs offer the same flattened pick-lists — one per
// app — built from the bathroom / electronics / documents / gear reads. A pick is the
// (kind, itemId) pair the polymorphic create-data needs, plus display fields.

import type { BathroomForm, EssentialKind } from "@/generated/prisma/enums";
import { canDecant } from "@/lib/liquids-compliance";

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
	/** Whose place pickers name, when it isn't the first: the item itself, or a bathroom size's product. */
	placedItemId: string;
	/** A toiletry that can go in a travel bottle: its form, and its own size (the most there is to pour). */
	decantable?: { form: BathroomForm; capacityMl: number | null };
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
 * the row itself. Archived items (no longer owned) aren't offered; ones already on
 * a trip stay there.
 */
export function buildEssentialCatalog(bathroom: BathroomProducts, electronics: Electronics, documents: Documents, gear: GearItems): EssentialItemCatalog {
	const bathroomPicks: EssentialItemPickOption[] = [];
	for (const product of bathroom) {
		if (product.archivedAt) continue;
		for (const variant of product.variants) {
			bathroomPicks.push({
				key: pickKey("Bathroom", variant.id),
				kind: "Bathroom",
				itemId: variant.id,
				name: [generateBathroomName(product), variantLabel(variant, product.sizeUnit ?? undefined)].filter(Boolean).join(" · "),
				// A size with its own photo (the refill pouch) shows that one.
				imageKey: variant.imageKey ?? primaryImageKey(product),
				placedItemId: product.id,
				...(canDecant(product.nature, product.form) && { decantable: { form: product.form!, capacityMl: variant.capacityMl } }),
			});
		}
	}

	const electronicPicks: EssentialItemPickOption[] = electronics
		.filter((e) => !e.archivedAt)
		.map((e) => ({
			key: pickKey("Electronic", e.id),
			kind: "Electronic",
			itemId: e.id,
			name: e.name,
			imageKey: primaryImageKey(e),
			placedItemId: e.id,
		}));

	const documentPicks: EssentialItemPickOption[] = documents
		.filter((d) => !d.archivedAt)
		.map((d) => ({
			key: pickKey("Document", d.id),
			kind: "Document",
			itemId: d.id,
			name: d.name,
			imageKey: null,
			placedItemId: d.id,
		}));

	const gearPicks: EssentialItemPickOption[] = gear
		.filter((g) => !g.archivedAt)
		.map((g) => ({
			key: pickKey("Gear", g.id),
			kind: "Gear",
			itemId: g.id,
			name: generateGearName(g),
			imageKey: primaryImageKey(g),
			placedItemId: g.id,
		}));

	return {
		bathroom: bathroomPicks,
		electronic: electronicPicks,
		document: documentPicks,
		gear: gearPicks,
	};
}
