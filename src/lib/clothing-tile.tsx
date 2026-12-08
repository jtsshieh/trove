import { Shirt } from "lucide-react";

import { swatchFor } from "@/app/(app)/closet/clothing/constants";
import type { TileContent } from "@/components/tile";

import { brandLogoSrc } from "./brand-logos";
import { primaryImageKey, secondaryImageKey, type ClothingWithImages } from "./item-images";
import { generateClothingName } from "./generate-clothing-name";

/**
 * A piece of clothing as a tile. The title is what tells pieces apart at a glance,
 * the brand's line ("Commission") or the type when there's none ("T-Shirt"); the
 * brand is the mark on the photo and the color is the line under it, so neither
 * has to be spelled out in a name that gets cut off.
 */
export function clothingTileContent(clothing: ClothingWithImages & { brand?: { logoKey: string | null } | null }): TileContent {
	const { brandLine, typeName, color, colorName, colorHex, modifier, brandName } = clothing;
	// The maker's colorway when it's known: it's what's on the tag.
	const subtitle = [colorName || color, brandLine ? typeName : null, modifier].filter(Boolean).join(" · ");
	return {
		title: brandLine || typeName,
		subtitle,
		label: generateClothingName(clothing),
		imageKey: primaryImageKey(clothing),
		flipImageKey: secondaryImageKey(clothing),
		fallbackIcon: <Shirt />,
		swatch: swatchFor(color, colorHex) ?? null,
		brandLogo: brandLogoSrc({ name: brandName, logoKey: clothing.brand?.logoKey }),
		brandName,
	};
}
