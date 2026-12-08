import type { ReactNode } from "react";

import type { Zone } from "@/lib/dnd/zone";

import type { TripClothingBoard } from "../_data/fetchers";

/** A single clothing provision with its joined clothing + type, as the board uses it. */
export type BoardProvision = TripClothingBoard["clothingProvisions"][number];

/** Renders one draggable piece tile into a zone (stackCount: same piece N× here). */
export type RenderPiece = (provision: BoardProvision, index: number, zone: Zone, stackCount?: number) => ReactNode;

/** A day-scoped outfit grouping. */
export type BoardOutfit = TripClothingBoard["tripOutfits"][number];

/** A per-day note. */
export type BoardNote = TripClothingBoard["dayNotes"][number];

/** The wardrobe catalog entry shown in the closet panel. */
export type ClosetItem = {
	id: string;
	imageKey: string | null;
	typeName: string;
	type: { category: string };
} & Record<string, unknown>;
