import { NATURE } from "@/app/(app)/bathroom/_components/stock-ui";
import type { TileContent } from "@/components/tile";
import type { BathroomProduct, ItemNature, ItemVariant } from "@/generated/prisma/client";

import { brandLogoSrc } from "./brand-logos";
import { generateBathroomName, variantLabel } from "./generate-bathroom-name";
import { primaryImageKey, secondaryImageKey } from "./item-images";
import type { VolumeUnitKey } from "./units";

type TileProduct = Pick<BathroomProduct, "name" | "line" | "scent" | "typeName" | "brandName"> & {
	nature: ItemNature;
	sizeUnit?: VolumeUnitKey | null;
	images: readonly { key: string; label: string | null }[];
	variants: readonly Pick<ItemVariant, "label" | "capacityMl" | "weightG" | "count" | "imageKey">[];
	brand?: { logoKey: string | null } | null;
	forProduct?: Pick<BathroomProduct, "name" | "line"> | null;
};

/**
 * An essential as a tile, the way a piece of clothing is: the title is what tells
 * products apart at a glance, the product line ("Toleriane Double Repair") or what
 * it is when there's none ("Body Wash"); the brand is the mark on the photo, and
 * the line under it says what it is, its scent and its size ("Face Moisturizer ·
 * 75 mL", "Sea Salt & Cedar · 532 mL").
 */
export function bathroomTileContent(product: TileProduct, unit: VolumeUnitKey = "Milliliters"): TileContent {
	const { line, name, scent, brandName } = product;
	// A product sized in its own unit (a US bottle in fl oz) reads that way everywhere.
	const sizes = product.variants.map((v) => variantLabel(v, product.sizeUnit ?? unit)).filter((s): s is string => !!s);
	const size = sizes.length > 1 ? `${sizes.length} sizes` : sizes[0];
	const Icon = NATURE[product.nature].icon;
	const variantPhotos = product.variants.flatMap((v) => (v.imageKey ? [v.imageKey] : []));
	const fullName = generateBathroomName(product);
	return {
		title: line || name,
		// An accessory says what it's for: "Travel Case · For Electric Toothbrush".
		subtitle:
			[line ? name : null, scent, size, product.forProduct ? `For ${product.forProduct.line || product.forProduct.name}` : null].filter(Boolean).join(" · ") ||
			product.typeName ||
			NATURE[product.nature].plural,
		label: sizes.length ? `${fullName}, ${sizes.join(", ")}` : fullName,
		imageKey: primaryImageKey(product) ?? variantPhotos[0] ?? null,
		flipImageKey: product.images.length ? secondaryImageKey(product) : (variantPhotos[1] ?? null),
		fallbackIcon: <Icon strokeWidth={1.8} />,
		brandLogo: brandLogoSrc({ name: brandName, logoKey: product.brand?.logoKey }),
		brandName,
	};
}
