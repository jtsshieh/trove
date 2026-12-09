import { Luggage as LuggageIcon, Package } from "lucide-react";

import { swatchFor } from "@/app/(app)/closet/clothing/constants";
import type { TileContent } from "@/components/tile";
import type { Container, Luggage } from "@/generated/prisma/client";

import { brandLogoSrc } from "./brand-logos";
import { primaryImageKey, secondaryImageKey } from "./item-images";

type Named = Pick<Luggage | Container, "brandName" | "line" | "name">;

/** A piece's full name: brand, line, then what it is ("Away Bigger Carry-On Flex Carry-On"). */
export function generatePackingGearName({ brandName, line, name }: Named) {
	return [brandName, line, name].filter(Boolean).join(" ");
}

type WithImages = { images: readonly { key: string; label: string | null }[] };

/**
 * A packing piece as a tile, the way gear is: the title is the product line when
 * there is one, else what it is; the brand is the mark on the photo, and the line
 * under it is what it is and its color ("Carry-On · Coast Blue").
 */
function packingTileContent(item: Named & Pick<Luggage, "color"> & WithImages, fallback: string | null, icon: TileContent["fallbackIcon"]): TileContent {
	const { line, name, color, brandName } = item;
	// "Bigger Carry-On" already says Carry-On: don't repeat what it is under it.
	const said = line && name && line.toLowerCase().includes(name.toLowerCase());
	const subtitle = [line && !said ? name : null, color].filter(Boolean).join(" · ");
	return {
		title: line || name,
		subtitle: subtitle || fallback,
		label: generatePackingGearName(item),
		imageKey: primaryImageKey(item),
		flipImageKey: secondaryImageKey(item),
		fallbackIcon: icon,
		swatch: swatchFor(color) ?? null,
		brandLogo: brandLogoSrc({ name: brandName, logoKey: null }),
		brandName,
	};
}

export function luggageTileContent(luggage: Luggage & WithImages): TileContent {
	return packingTileContent(luggage, null, <LuggageIcon />);
}

export function containerTileContent(container: Container & WithImages): TileContent {
	return packingTileContent(container, container.type === "Clothes" ? "For clothes" : "For essentials", <Package />);
}
