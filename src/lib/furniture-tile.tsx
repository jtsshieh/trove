import { KIND_META } from "@/app/(app)/home/kinds";
import { swatchFor } from "@/app/(app)/closet/clothing/constants";
import type { TileContent } from "@/components/tile";
import type { Furniture } from "@/generated/prisma/client";

import { brandLogoSrc } from "./brand-logos";
import { primaryImageKey, secondaryImageKey } from "./item-images";

type Named = Pick<Furniture, "brandName" | "line" | "name">;

/** An item's full name: brand, line, then what it is ("FlexiSpot E7 Standing Desk Frame"). */
export function generateFurnitureName({ brandName, line, name }: Named) {
	return [brandName, line, name].filter(Boolean).join(" ");
}

type TileFurniture = Furniture & {
	images: readonly { key: string; label: string | null }[];
};

/**
 * A furniture item as a tile, the way an electronic is: the title is the product line
 * when there is one, else what it is; the brand is the mark on the photo, and the
 * line under it is what it is, its size and its color ("Desktop · 48 × 30 in · Black").
 */
export function furnitureTileContent(furniture: TileFurniture): TileContent {
	const { line, name, size, color, brandName } = furniture;
	const Icon = KIND_META[furniture.kind].icon;
	const subtitle = [line ? name : null, size, color].filter(Boolean).join(" · ");
	return {
		title: line || name,
		subtitle: subtitle || KIND_META[furniture.kind].label,
		label: generateFurnitureName(furniture),
		imageKey: primaryImageKey(furniture),
		flipImageKey: secondaryImageKey(furniture),
		fallbackIcon: <Icon strokeWidth={1.8} />,
		swatch: swatchFor(color) ?? null,
		brandLogo: brandLogoSrc({ name: brandName, logoKey: null }),
		brandName,
	};
}
