import { FileText } from "lucide-react";

import type { TileContent } from "@/components/tile";
import type { ItemDomain } from "@/generated/prisma/enums";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { clothingTileContent } from "@/lib/clothing-tile";
import { electronicTileContent } from "@/lib/electronic-tile";
import { furnitureTileContent } from "@/lib/furniture-tile";
import { gearTileContent } from "@/lib/gear-tile";
import { containerTileContent, luggageTileContent } from "@/lib/packing-gear-tile";
import type { BoardEntry } from "@/lib/places-board";

/**
 * An item on the board as the same tile its own section shows. `fits` names the
 * devices a case or accessory goes with, for its "Fits …" line (see fitNames).
 */
export function entryTile(
	entry: Pick<BoardEntry, "clothing" | "electronic" | "gear" | "furniture" | "luggage" | "container" | "document" | "bathroomProduct" | "nature" | "variants">,
	fits: readonly string[] = [],
): TileContent {
	if (entry.clothing) return clothingTileContent(entry.clothing);
	if (entry.electronic) return electronicTileContent(entry.electronic, fits);
	if (entry.gear) return gearTileContent(entry.gear);
	if (entry.furniture) return furnitureTileContent(entry.furniture);
	if (entry.luggage) return luggageTileContent(entry.luggage);
	if (entry.container) return containerTileContent(entry.container);
	if (entry.bathroomProduct) return bathroomTileContent({ ...entry.bathroomProduct, nature: entry.nature, variants: entry.variants });
	return { title: entry.document?.name ?? "Document", subtitle: "Document", fallbackIcon: <FileText strokeWidth={1.8} /> };
}

/** The sections the board groups items by, in the launcher's order: where each lives, and whose accent it wears. */
export const DOMAIN_GROUPS: { label: string; domains: ItemDomain[]; href: string; appId: string }[] = [
	{ label: "Clothing", domains: ["Clothing"], href: "/closet", appId: "closet" },
	{ label: "Electronics", domains: ["Electronic"], href: "/electronics", appId: "electronics" },
	{ label: "Gear", domains: ["Gear"], href: "/gear", appId: "gear" },
	{ label: "Packing gear", domains: ["Luggage", "Container"], href: "/gear/luggage", appId: "gear" },
	{ label: "Home items", domains: ["Furniture"], href: "/home", appId: "home" },
	{ label: "Bathroom", domains: ["BathroomProduct"], href: "/bathroom", appId: "bathroom" },
	{ label: "Documents", domains: ["Document"], href: "/documents", appId: "documents" },
];
