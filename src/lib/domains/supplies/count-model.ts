/**
 * The pure parts of a stock count, shared by the Count mode on Inventory › Stock
 * and the service that saves it.
 */

/** What a supply has at a location, by kind: summed over its sizes. */
export interface CountTally {
	inUse: number;
	spare: number;
	refills: number;
}

export const tallyTotal = (t: CountTally) => t.inUse + t.spare + t.refills;

/**
 * A count's line in History, beyond its before and after: which kinds changed
 * ("in use 1 → 2 · spare 4 → 3"), or null when nothing did.
 */
export function countNote(before: CountTally, after: CountTally): string | null {
	const parts = (
		[
			["in use", before.inUse, after.inUse],
			["spare", before.spare, after.spare],
			["refills", before.refills, after.refills],
		] as const
	)
		.filter(([, from, to]) => from !== to)
		.map(([label, from, to]) => `${label} ${from} → ${to}`);
	return parts.length ? parts.join(" · ") : null;
}

/** A unit a count could take away. */
export interface CountedUnit {
	id: string;
	batchId: string | null;
	placeId: string | null;
	openedAt: Date | null;
}

/**
 * Which `n` units a count takes away: ones a count added (no batch) first, then
 * those away from where new ones go (`preferAt` keeps its own longest), newest
 * first, so what was bought and started earliest keeps its history.
 */
export function unitsToRemove<U extends CountedUnit>(units: readonly U[], n: number, preferAt: string): U[] {
	if (n <= 0) return [];
	const rank = (u: U) => (u.batchId ? 2 : 0) + (u.placeId === preferAt ? 1 : 0);
	return [...units].sort((a, b) => rank(a) - rank(b) || (b.openedAt?.getTime() ?? 0) - (a.openedAt?.getTime() ?? 0) || b.id.localeCompare(a.id)).slice(0, n);
}
