import type { Movement, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db.server";

import { tileInclude } from "./holdings";

/** A bathroom variant as the log names it ("Travel · 100 mL"), formatted on the client in the user's unit. */
const variantSelect = {
	label: true,
	capacityMl: true,
	weightG: true,
	count: true,
	isRefill: true,
	product: { select: { id: true, sizeUnit: true } },
} as const;

type LoggedVariant = Prisma.BathroomVariantGetPayload<{ select: typeof variantSelect }>;

/**
 * One line of the log. Moves and state changes are Movement rows; bathroom stock
 * keeps its own records, so a batch bought and the units opened and used up are
 * read from those instead of being copied into the log. A used-up refill is a
 * refill of the product's open bottle.
 */
export type HistoryEvent =
	| { kind: "movement"; id: string; at: Date; itemId: string; movement: Movement }
	| { kind: "bought"; id: string; at: Date; itemId: string; quantity: number; variant: LoggedVariant; retailer: string | null }
	| UnitEvent;

type UnitEvent = { kind: "opened" | "usedUp" | "refilled"; id: string; at: Date; itemId: string; quantity: number; variant: LoggedVariant };

export type HistoryItem = Prisma.ItemGetPayload<{ include: typeof tileInclude }>;

/**
 * The newest `limit` changes across everything, newest first, with the items they
 * touched. Each source is read up to `limit` and merged, so a longer page is a
 * bigger `limit` (no cursor to break on the many rows that share a timestamp).
 */
export async function getHistory(userId: string, limit: number) {
	const take = limit + 1;
	const [movements, batches, opened, finished] = await Promise.all([
		prisma.movement.findMany({ where: { userId }, orderBy: [{ at: "desc" }, { id: "desc" }], take }),
		prisma.bathroomBatch.findMany({
			where: { userId },
			orderBy: [{ acquiredAt: "desc" }, { id: "desc" }],
			take,
			select: { id: true, acquiredAt: true, quantity: true, retailer: true, variantId: true, variant: { select: variantSelect } },
		}),
		prisma.bathroomUnit.findMany({
			where: { userId, openedAt: { not: null } },
			orderBy: [{ openedAt: "desc" }, { id: "desc" }],
			take,
			select: { id: true, openedAt: true, variantId: true, variant: { select: variantSelect } },
		}),
		prisma.bathroomUnit.findMany({
			where: { userId, state: "Gone", endedAt: { not: null } },
			orderBy: [{ endedAt: "desc" }, { id: "desc" }],
			take,
			select: { id: true, endedAt: true, variantId: true, variant: { select: variantSelect } },
		}),
	]);

	// Bathroom products appear by their item row, like everything else in the log.
	const productIds = [...new Set([...batches, ...opened, ...finished].map((b) => b.variant.product.id))];
	const items = await prisma.item.findMany({
		where: { userId, OR: [{ id: { in: [...new Set(movements.map((m) => m.itemId))] } }, { bathroomProductId: { in: productIds } }] },
		include: tileInclude,
	});
	const itemOfProduct = new Map(items.flatMap((i) => (i.bathroomProductId ? [[i.bathroomProductId, i.id] as const] : [])));

	// Units opened or used up together (one tap, one variant) read as one line.
	const grouped = new Map<string, UnitEvent>();
	const group = (kind: UnitEvent["kind"], unit: { id: string; variantId: string; variant: LoggedVariant }, at: Date) => {
		const key = `${kind}:${unit.variantId}:${at.getTime()}`;
		const seen = grouped.get(key);
		if (seen) seen.quantity += 1;
		else grouped.set(key, { kind, id: unit.id, at, itemId: itemOfProduct.get(unit.variant.product.id) ?? "", quantity: 1, variant: unit.variant });
	};
	for (const unit of opened) group("opened", unit, unit.openedAt!);
	for (const unit of finished) group(unit.variant.isRefill ? "refilled" : "usedUp", unit, unit.endedAt!);

	const events: HistoryEvent[] = [
		...movements.map((m) => ({ kind: "movement" as const, id: m.id, at: m.at, itemId: m.itemId, movement: m })),
		...batches.map((b) => ({
			kind: "bought" as const,
			id: b.id,
			at: b.acquiredAt,
			itemId: itemOfProduct.get(b.variant.product.id) ?? "",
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
