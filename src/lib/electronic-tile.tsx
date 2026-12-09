import { DEVICE_TYPE_META, KIND_META, isProtection } from "@/app/(app)/electronics/kinds";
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
 * specs are the line under it ("Dual USB-C Charger · 20W · 2× USB-C"). `fits` names
 * the devices a case or screen protector is linked to.
 */
export function electronicTileContent(electronic: TileElectronic, fits: readonly string[] = [], parts: readonly string[] = []): TileContent {
	const { line, name, color, brandName } = electronic;
	// A case or screen protector says which device it's for: "Fits iPad Pro 13-inch (M4)".
	const fitsLine = isProtection(electronic.kind) && fits.length ? `Fits ${fits.join(", ")}` : null;
	// A device type (phone, printer, light…) is more telling than the kind.
	const meta = electronic.deviceType ? DEVICE_TYPE_META[electronic.deviceType] : KIND_META[electronic.kind];
	const Icon = meta.icon;
	// A device with parts inside names them: "With 2× Red Plus".
	const partsLine = parts.length ? `With ${parts.join(", ")}` : null;
	const subtitle = [fitsLine, line ? name : null, ...electronicSpecs(electronic), color, partsLine].filter(Boolean).join(" · ");
	return {
		title: line || name,
		subtitle: subtitle || meta.label,
		label: generateElectronicName(electronic),
		imageKey: primaryImageKey(electronic),
		flipImageKey: secondaryImageKey(electronic),
		fallbackIcon: <Icon strokeWidth={1.8} />,
		swatch: swatchFor(color) ?? null,
		brandLogo: brandLogoSrc({ name: brandName, logoKey: electronic.brand?.logoKey }),
		brandName,
	};
}
