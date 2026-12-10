// The Essentials packing layer is item-polymorphic: a provision (or group item)
// references exactly one of a bathroom variant, an electronic, a document, or gear,
// matching its `kind`. These helpers centralise the include shape, display
// resolution, and the create-data FK so every trips consumer agrees.

import type { VolumeUnitKey } from "@/lib/units";
import type { ReactNode } from "react";

import type { TileContent } from "@/components/tile";
import type { BathroomForm, EssentialKind, ItemNature } from "@/generated/prisma/enums";
import { brandLogoSrc } from "@/lib/brand-logos";
import { generateGearName } from "@/lib/gear-tile";
import { decantPhrase } from "@/lib/packing-gear-tile";
import { generateBathroomName, variantLabel } from "@/lib/generate-bathroom-name";
import { itemImagesInclude, primaryImageKey } from "@/lib/item-images";

// Prisma `include` for resolving a provision/group-item's polymorphic item.
const brandLogo = { brand: { select: { logoKey: true } } } as const;
export const essentialItemInclude = {
	variant: { include: { item: { include: { bathroomProduct: { include: { ...brandLogo, ...itemImagesInclude } } } } } },
	electronic: { include: { ...brandLogo, ...itemImagesInclude } },
	document: true,
	gear: { include: itemImagesInclude },
	decantContainer: true,
} as const;

export interface ResolvedEssentialItem {
	kind: EssentialKind;
	itemId: string; // the polymorphic FK value
	/** The full name ("Body Wash · Travel size"). */
	name: string;
	imageKey: string | null;
	/** A tile's two lines: the product, then the variant or type (or the bottle it's decanted into). */
	title: string;
	subtitle: string | null;
	/** The travel bottle it's decanted into on this trip or template, if it is. */
	decant: { containerId: string; phrase: string; capacityMl: number | null; fillMl: number | null } | null;
	brandName: string | null;
	brandLogoKey: string | null;
}

// Structural shape produced by `essentialItemInclude` (works for both
// EssentialProvision and EssentialGroupItem rows).
export interface PolymorphicItemRow {
	/** The travel bottle it's decanted into, and how much goes in. */
	decantContainer?: { id: string; capacityMl: number | null; style: "Squeeze" | "Spray" | "CreamJar" | "Pump" | null } | null;
	fillMl?: number | null;
	variant: {
		id: string;
		label: string | null;
		imageKey?: string | null;
		capacityMl?: number | null;
		weightG?: number | null;
		count?: number | null;
		item: {
			nature?: ItemNature;
			bathroomProduct: {
				name: string;
				form?: BathroomForm | null;
				sizeUnit?: VolumeUnitKey | null;
				line?: string | null;
				scent?: string | null;
				images: readonly { key: string }[];
				typeName?: string | null;
				brandName?: string | null;
				brand?: { logoKey: string | null } | null;
			} | null;
		};
	} | null;
	electronic: {
		id: string;
		name: string;
		images: readonly { key: string }[];
		model?: string | null;
		brandName?: string | null;
		brand?: { logoKey: string | null } | null;
	} | null;
	document: { id: string; name: string } | null;
	gear?: {
		id: string;
		name: string;
		line: string | null;
		size: string | null;
		color: string | null;
		brandName: string | null;
		images: readonly { key: string }[];
	} | null;
}

export function resolveEssentialItem(row: PolymorphicItemRow): ResolvedEssentialItem {
	if (row.variant?.item.bathroomProduct) {
		const v = row.variant;
		const product = row.variant.item.bathroomProduct;
		const { line, name, scent } = product;
		const fullName = generateBathroomName({ brandName: product.brandName ?? null, line: line ?? null, name, scent: scent ?? null });
		const bottle = row.decantContainer ?? null;
		// Decanted, the product's own size stays home: what travels is the bottle.
		const size = bottle
			? decantPhrase(bottle)
			: variantLabel({ label: v.label, capacityMl: v.capacityMl ?? null, weightG: v.weightG ?? null, count: v.count ?? null }, product.sizeUnit ?? undefined);
		return {
			kind: "Bathroom",
			itemId: v.id,
			decant: bottle ? { containerId: bottle.id, phrase: decantPhrase(bottle), capacityMl: bottle.capacityMl, fillMl: row.fillMl ?? null } : null,
			name: size ? `${fullName} · ${size}` : fullName,
			// A size with its own photo (the refill pouch) shows that one.
			imageKey: v.imageKey ?? primaryImageKey(product),
			// Like the catalog tile: the line or what it is, then the rest.
			title: line || name,
			subtitle: [line ? name : null, scent, size].filter(Boolean).join(" · ") || product.typeName || null,
			brandName: product.brandName ?? null,
			brandLogoKey: product.brand?.logoKey ?? null,
		};
	}
	if (row.electronic) {
		return {
			kind: "Electronic",
			decant: null,
			itemId: row.electronic.id,
			name: row.electronic.name,
			imageKey: primaryImageKey(row.electronic),
			title: row.electronic.name,
			subtitle: row.electronic.model ?? row.electronic.brandName ?? null,
			brandName: row.electronic.brandName ?? null,
			brandLogoKey: row.electronic.brand?.logoKey ?? null,
		};
	}
	if (row.document) {
		return {
			kind: "Document",
			decant: null,
			itemId: row.document.id,
			name: row.document.name,
			imageKey: null,
			title: row.document.name,
			subtitle: null,
			brandName: null,
			brandLogoKey: null,
		};
	}
	if (row.gear) {
		const g = row.gear;
		return {
			kind: "Gear",
			decant: null,
			itemId: g.id,
			name: generateGearName(g),
			imageKey: primaryImageKey(g),
			// Like the gear tile: the line or what it is, then the rest.
			title: g.line || g.name,
			subtitle: [g.line ? g.name : null, g.size, g.color].filter(Boolean).join(" · ") || null,
			brandName: g.brandName,
			brandLogoKey: null,
		};
	}
	throw new Error("Essential provision has no item");
}

/**
 * The item record a provision stands for, the way the item's own app keys it: a
 * bathroom size's product, else the electronic, document or gear item itself.
 */
export function essentialRecordId(row: PolymorphicItemRow): string {
	// The reads include the product's id; the shared row type doesn't name it.
	const product = row.variant?.item.bathroomProduct as { id?: string } | null | undefined;
	return product?.id ?? resolveEssentialItem(row).itemId;
}

// Build the create-data polymorphic FK (+ kind) from a (kind, itemId) pair.
export function essentialItemFk(kind: EssentialKind, itemId: string) {
	return {
		kind,
		variantId: kind === "Bathroom" ? itemId : null,
		electronicId: kind === "Electronic" ? itemId : null,
		documentId: kind === "Document" ? itemId : null,
		gearId: kind === "Gear" ? itemId : null,
	};
}

/** An essential as a tile (see Tile); `icon` stands in for a missing photo. */
export function essentialTileContent(item: ResolvedEssentialItem, icon: ReactNode): TileContent {
	return {
		title: item.title,
		subtitle: item.subtitle ?? undefined,
		label: item.name,
		imageKey: item.imageKey,
		fallbackIcon: icon,
		brandLogo: brandLogoSrc({ name: item.brandName, logoKey: item.brandLogoKey }),
		brandName: item.brandName,
	};
}
