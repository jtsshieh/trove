import { KIND_META } from "@/app/(app)/electronics/kinds";
import { swatchFor } from "@/app/(app)/closet/clothing/constants";
import type { TileContent } from "@/components/tile";
import type { Electronic, ElectronicPort } from "@/generated/prisma/client";

import { brandLogoSrc } from "./brand-logos";
import { electronicSpecs, generateElectronicName } from "./generate-electronic-name";
import { primaryImageKey, secondaryImageKey } from "./item-images";

type TileElectronic = Electronic & {
	images: readonly { key: string; label: string | null }[];
	ports?: readonly Pick<ElectronicPort, "connector" | "count">[];
	brand?: { logoKey: string | null } | null;
};

/**
 * An electronic as a tile, the way a piece of clothing is: the title is what tells
 * items apart at a glance, the product line ("PowerIQ 3.0") or what it is when
 * there's none ("USB-C Power Adapter"); the brand is the mark on the photo and the
 * specs are the line under it ("Dual USB-C Charger · 20W · 2× USB-C").
 */
export function electronicTileContent(electronic: TileElectronic): TileContent {
	const { line, name, color, brandName } = electronic;
	const Icon = KIND_META[electronic.kind].icon;
	const subtitle = [line ? name : null, ...electronicSpecs(electronic), color].filter(Boolean).join(" · ");
	return {
		title: line || name,
		subtitle: subtitle || KIND_META[electronic.kind].label,
		label: generateElectronicName(electronic),
		imageKey: primaryImageKey(electronic),
		flipImageKey: secondaryImageKey(electronic),
		fallbackIcon: <Icon strokeWidth={1.8} />,
		swatch: swatchFor(color) ?? null,
		brandLogo: brandLogoSrc({ name: brandName, logoKey: electronic.brand?.logoKey }),
		brandName,
	};
}
