import type { Movement, Prisma } from "@/generated/prisma/client";
import { MovementKind } from "@/generated/prisma/enums";
import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";

import { tileInclude } from "./holdings";

/** A size as the log names it ("Travel · 100 mL"), formatted on the client in the user's unit. */
const variantSelect = {
	label: true,
	capacityMl: true,
	weightG: true,
	count: true,
	isRefill: true,
	itemId: true,
	// A bathroom product's sizes may read in its own unit (a US bottle in fl oz).
	item: { select: { bathroomProduct: { select: { sizeUnit: true } } } },
} as const;

type LoggedVariant = Prisma.ItemVariantGetPayload<{ select: typeof variantSelect }>;

/**
 * One line of the log. Moves are Movement rows; supplies keep their own
 * records, so a batch bought and the units opened and used up are
 * read from those instead of being copied into the log. A used-up refill is a
 * refill of the product's open bottle.
 */
export type HistoryEvent =
	/** `carried`: the attached items the host's change took along, named on its line. */
	| { kind: "movement"; id: string; at: Date; itemId: string; movement: Movement; carried: string[] }
	| { kind: "bought"; id: string; at: Date; itemId: string; quantity: number; variant: LoggedVariant; retailer: string | null }
	| UnitEvent;

/** `onItemId`: the host a unit was put on ("Put on iPhone") or used up on. */
type UnitEvent = {
	kind: "opened" | "usedUp" | "refilled";
	id: string;
	at: Date;
	itemId: string;
	quantity: number;
	variant: LoggedVariant;
	onItemId: string | null;
};

export type HistoryItem = Prisma.ItemGetPayload<{ include: typeof tileInclude }>;

/**
 * The newest `limit` changes across everything (or one item, with `itemId`),
 * newest first, with the items they touched. Each source is read up to `limit`
 * and merged, so a longer page is a bigger `limit` (no cursor to break on the
 * many rows that share a timestamp).
 */
export async function getHistory(userId: string, limit: number, itemId?: string) {
	const take = limit + 1;
	// An undefined itemId leaves it out of each filter. One item's history takes in
	// what was attached to or detached from it, and the units put on it.
	const ofItem = itemId ? { OR: [{ variant: { itemId } }, { onItemId: itemId }] } : {};
	const [movements, batches, opened, finished] = await Promise.all([
		prisma.movement.findMany({
			// The log shows a host's change once; what it carried along shows in each carried item's own history.
			where: itemId ? { userId, OR: [{ itemId }, { hostId: itemId, kind: { in: [MovementKind.Attached, MovementKind.Detached] } }] } : { userId, withId: null },
			orderBy: [{ at: "desc" }, { id: "desc" }],
			take,
			include: { carried: { select: { itemId: true } } },
		}),
		prisma.itemBatch.findMany({
			where: { userId, variant: { itemId } },
			orderBy: [{ acquiredAt: "desc" }, { id: "desc" }],
			take,
			select: { id: true, acquiredAt: true, quantity: true, retailer: true, variantId: true, variant: { select: variantSelect } },
		}),
		prisma.itemUnit.findMany({
			where: { userId, openedAt: { not: null }, ...ofItem },
			orderBy: [{ openedAt: "desc" }, { id: "desc" }],
			take,
			select: { id: true, openedAt: true, variantId: true, onItemId: true, variant: { select: variantSelect } },
		}),
		prisma.itemUnit.findMany({
			where: { userId, state: "Gone", endedAt: { not: null }, ...ofItem },
			orderBy: [{ endedAt: "desc" }, { id: "desc" }],
			take,
			select: { id: true, endedAt: true, variantId: true, onItemId: true, variant: { select: variantSelect } },
		}),
	]);

	const itemIds = new Set([
		...movements.flatMap((m) => [m.itemId, ...(m.hostId ? [m.hostId] : []), ...m.carried.map((c) => c.itemId)]),
		...[batches, opened, finished].flat().map((b) => b.variant.itemId),
		...[opened, finished].flat().flatMap((u) => (u.onItemId ? [u.onItemId] : [])),
	]);
	const items = await prisma.item.findMany({ where: { userId, id: { in: [...itemIds] } }, include: tileInclude });

	// Units opened or used up together (one tap, one variant) read as one line.
	const grouped = new Map<string, UnitEvent>();
	const group = (kind: UnitEvent["kind"], unit: { id: string; variantId: string; onItemId: string | null; variant: LoggedVariant }, at: Date) => {
		const key = `${kind}:${unit.variantId}:${unit.onItemId}:${at.getTime()}`;
		const seen = grouped.get(key);
		if (seen) seen.quantity += 1;
		else grouped.set(key, { kind, id: unit.id, at, itemId: unit.variant.itemId, quantity: 1, variant: unit.variant, onItemId: unit.onItemId });
	};
	for (const unit of opened) group("opened", unit, unit.openedAt!);
	for (const unit of finished) group(unit.variant.isRefill ? "refilled" : "usedUp", unit, unit.endedAt!);

	const events: HistoryEvent[] = [
		...movements.map(({ carried, ...m }) => ({
			kind: "movement" as const,
			id: m.id,
			at: m.at,
			itemId: m.itemId,
			movement: m,
			carried: carried.map((c) => c.itemId),
		})),
		...batches.map((b) => ({
			kind: "bought" as const,
			id: b.id,
			at: b.acquiredAt,
			itemId: b.variant.itemId,
			quantity: b.quantity,
			variant: b.variant,
			retailer: b.retailer,
		})),
		...grouped.values(),
	]
		.filter((e) => e.itemId)
		.sort((a, b) => b.at.getTime() - a.at.getTime() || b.id.localeCompare(a.id));

	return {
		events: events.slice(0, limit),
		items: Object.fromEntries(items.map((i) => [i.id, i])) as Record<string, HistoryItem>,
		more: events.length > limit || [movements, batches, opened, finished].some((rows) => rows.length === take),
	};
}

/**
 * One item's log, newest first: its moves, what was attached to it or put on it,
 * and for a supply the batches bought and the units started and used up, in any
 * app; with the items its lines name.
 */
export async function getItemHistory(userId: string, itemId: string) {
	const item = await prisma.item.findUnique({ where: { id: itemId }, select: { userId: true } });
	if (item?.userId !== userId) throw new ApiError(404, "Item not found");
	const { events, items } = await getHistory(userId, 200, itemId);
	return { events, items };
}
