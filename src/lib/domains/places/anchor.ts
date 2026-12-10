import type { Holding } from "@/generated/prisma/client";
import { HoldingState } from "@/generated/prisma/enums";

export type Anchor = Pick<Holding, "placeId" | "state" | "outTo" | "quantity" | "since">;

/**
 * Where an item's attached things are: with its biggest holding that isn't out (else
 * its biggest one out), the oldest on a tie. A host is nearly always one unit in one
 * place; a pile of three curtains carries its motor with the most of them.
 */
export function anchorOf<H extends Anchor>(holdings: readonly H[]): H | null {
	const rank = (h: Anchor) => (h.state === HoldingState.Out ? 0 : 1);
	return holdings.toSorted((a, b) => rank(b) - rank(a) || b.quantity - a.quantity || new Date(a.since).getTime() - new Date(b.since).getTime())[0] ?? null;
}

/** Whether two anchors are the same place in the same state (out with the same one). */
export const sameAnchor = (a: Anchor | null, b: Anchor | null) => a?.placeId === b?.placeId && a?.state === b?.state && a?.outTo === b?.outTo;
