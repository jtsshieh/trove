import { KIND_META } from "@/app/(app)/gear/kinds";
import { swatchFor } from "@/app/(app)/closet/clothing/constants";
import type { TileContent } from "@/components/tile";
import type { Gear } from "@/generated/prisma/client";

import { brandLogoSrc } from "./brand-logos";
import { primaryImageKey, secondaryImageKey } from "./item-images";

type Named = Pick<Gear, "brandName" | "line" | "name">;

/** An item's full name: brand, line, then what it is ("Hydro Flask Flex Lid Wide Mouth Bottle"). */
export function generateGearName({ brandName, line, name }: Named) {
	return [brandName, line, name].filter(Boolean).join(" ");
}

type TileGear = Gear & { images: readonly { key: string; label: string | null }[] };

/**
 * A gear item as a tile, the way an electronic is: the title is the product line
 * when there is one, else what it is; the brand is the mark on the photo, and the
 * line under it is what it is, its size and its color ("Wide Mouth Bottle · 20 oz · White").
 */
export function gearTileContent(gear: TileGear): TileContent {
	const { line, name, size, color, brandName } = gear;
	const Icon = KIND_META[gear.kind].icon;
	const subtitle = [line ? name : null, size, color].filter(Boolean).join(" · ");
	return {
		title: line || name,
		subtitle: subtitle || KIND_META[gear.kind].label,
		label: generateGearName(gear),
		imageKey: primaryImageKey(gear),
		flipImageKey: secondaryImageKey(gear),
		fallbackIcon: <Icon strokeWidth={1.8} />,
		swatch: swatchFor(color) ?? null,
		brandLogo: brandLogoSrc({ name: brandName, logoKey: null }),
		brandName,
	};
}
