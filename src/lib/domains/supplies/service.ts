import type { Prisma } from "@/generated/prisma/client";

import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";
import { requirePlace } from "@/lib/domains/places/service";
import { rankAfter } from "@/lib/dnd/lexorank";

import type {
	AddBatchInput,
	CreateVariantInput,
	EditVariantInput,
	FinishUnitInput,
	SetHomesInput,
	MoveUnitsInput,
	OpenUnitInput,
	RefillUnitInput,
	UseOneInput,
} from "./schemas";
import { shelfState } from "./schemas";

/**
 * Supplies: anything used up or laundered, in any section. Sizes, the batches
 * they were bought in, and each unit's lifecycle (sealed, open, out on a trip,
 * dirty, gone). Every function takes the caller's `userId` and 404s on rows it
 * doesn't own; unit changes run in transactions so the ledger stays consistent.
 */

/** Loads a variant (with its item), 404ing if not owned by `userId`. */
async function requireVariant(userId: string, id: string) {
	const variant = await prisma.itemVariant.findUnique({
		where: { id },
		include: { item: true },
	});
	if (!variant || variant.item.userId !== userId) throw new ApiError(404, "Variant not found");
	return variant;
}

/** Loads a batch, 404ing if it doesn't belong to `userId`. */
async function requireBatch(userId: string, id: string) {
	const batch = await prisma.itemBatch.findUnique({ where: { id } });
	if (batch?.userId !== userId) throw new ApiError(404, "Batch not found");
	return batch;
}

/** Next lexorank after a product's last variant. */
async function nextVariantRank(itemId: string) {
	const last = await prisma.itemVariant.findFirst({
		where: { itemId },
		orderBy: { order: "desc" },
		select: { order: true },
	});
	return rankAfter(last?.order ?? null);
}

/** Add a size to an item. */
export async function addVariant(userId: string, itemId: string, input: CreateVariantInput) {
	const item = await prisma.item.findUnique({ where: { id: itemId } });
	if (item?.userId !== userId) throw new ApiError(404, "Item not found");
	return prisma.itemVariant.create({
		data: {
			label: input.label ?? null,
			capacityMl: input.capacityMl ?? null,
			weightG: input.weightG ?? null,
			count: input.count ?? null,
			imageKey: input.imageKey ?? null,
			isRefill: input.isRefill ?? false,
			order: await nextVariantRank(item.id),
			item: { connect: { id: item.id } },
		},
	});
}

export async function editVariant(userId: string, id: string, input: EditVariantInput) {
	const variant = await requireVariant(userId, id);
	return prisma.itemVariant.update({
		where: { id: variant.id },
		data: {
			label: input.label,
			capacityMl: input.capacityMl,
			weightG: input.weightG,
			count: input.count,
			imageKey: input.imageKey,
			isRefill: input.isRefill,
		},
	});
}

/**
 * Delete a size. With `unusedOnly`, only one never bought or used (no batches, no
 * units), so no purchase or history goes with it.
 */
export async function deleteVariant(userId: string, id: string, { unusedOnly = false } = {}) {
	const variant = await requireVariant(userId, id);
	if (unusedOnly) {
		const [batches, units] = await Promise.all([
			prisma.itemBatch.count({ where: { variantId: variant.id } }),
			prisma.itemUnit.count({ where: { variantId: variant.id } }),
		]);
		if (batches + units > 0) throw new ApiError(409, "It has been bought, so it stays");
	}
	await prisma.itemVariant.delete({ where: { id: variant.id } });
	return { ok: true as const };
}

/** Drag-to-reorder a variant within its product. */
export async function reorderVariant(userId: string, id: string, order: string) {
	const variant = await requireVariant(userId, id);
	await prisma.itemVariant.update({
		where: { id: variant.id },
		data: { order },
	});
	return { ok: true as const };
}

/**
 * Acquire a batch of a variant. Creates the ItemBatch AND inserts `quantity`
 * ItemUnit rows (state = InStock), all in one transaction so the on-hand count
 * never reflects a half-applied acquisition.
 */
export async function addBatch(userId: string, variantId: string, input: AddBatchInput) {
	const variant = await requireVariant(userId, variantId);
	// New units go where the user picked; there's no silent default.
	const { placeId } = input;
	if (placeId) await requirePlace(userId, placeId);
	if (input.startAt) {
		await requirePlace(userId, input.startAt);
		if (variant.isRefill || variant.item.nature !== "Consumable") throw new ApiError(400, "Only a bottle can go into use");
	}
	if (input.refillAt) {
		if (!variant.isRefill) throw new ApiError(400, "Only a refill refills a bottle");
		const bottle = await prisma.itemUnit.count({ where: { userId, state: "Open", placeId: input.refillAt, variant: { itemId: variant.itemId } } });
		if (!bottle) throw new ApiError(409, "Nothing in use there to refill");
	}
	return prisma.$transaction(async (tx) => {
		const batch = await tx.itemBatch.create({
			data: {
				quantity: input.quantity,
				acquiredAt: input.acquiredAt ?? new Date(),
				retailer: input.retailer || null,
				orderNumber: input.orderNumber || null,
				unitPriceCents: input.unitPriceCents ?? null,
				listPriceCents: input.listPriceCents ?? null,
				variant: { connect: { id: variant.id } },
				user: { connect: { id: userId } },
			},
		});
		const now = new Date();
		await tx.itemUnit.createMany({
			data: Array.from({ length: input.quantity }, (_, i) => {
				// The first one can go straight into use at its home, or refill the bottle there.
				if (i === 0 && input.startAt)
					return { state: "Open" as const, openedAt: now, variantId: variant.id, batchId: batch.id, placeId: input.startAt, userId };
				if (i === 0 && input.refillAt)
					return { state: "Gone" as const, endedAt: now, variantId: variant.id, batchId: batch.id, placeId: input.refillAt, userId };
				return { state: "InStock" as const, variantId: variant.id, batchId: batch.id, placeId, userId };
			}),
		});
		return batch;
	});
}

/**
 * Change how many a batch bought. More adds sealed units where its sealed ones
 * already wait (else where its others are, else its home's stock); fewer takes off
 * only sealed ones not away on a trip, newest first, so nothing opened or used
 * up loses its history.
 */
export async function resizeBatch(userId: string, id: string, quantity: number) {
	const batch = await requireBatch(userId, id);
	if (quantity === batch.quantity) return batch;
	return prisma.$transaction(async (tx) => {
		const units = await tx.itemUnit.findMany({ where: { batchId: batch.id }, select: { id: true, state: true, placeId: true, tripId: true } });
		if (quantity > batch.quantity) {
			const placeId =
				mostCommon(units.filter((u) => u.state === "InStock").map((u) => u.placeId)) ??
				mostCommon(units.map((u) => u.placeId)) ??
				(await stockOf(tx, batch.variantId));
			await tx.itemUnit.createMany({
				data: Array.from({ length: quantity - batch.quantity }, () => ({
					state: "InStock" as const,
					variantId: batch.variantId,
					batchId: batch.id,
					placeId,
					userId,
				})),
			});
		} else {
			const drop = batch.quantity - quantity;
			const sealed = units.filter((u) => u.state === "InStock" && !u.tripId).reverse();
			if (sealed.length < drop)
				throw new ApiError(
					409,
					sealed.length
						? `Only ${sealed.length} of these ${sealed.length === 1 ? "is" : "are"} still sealed; the rest are opened or used up`
						: "All of these are opened or used up, so none can come off",
				);
			await tx.itemUnit.deleteMany({ where: { id: { in: sealed.slice(0, drop).map((u) => u.id) } } });
		}
		return tx.itemBatch.update({ where: { id: batch.id }, data: { quantity } });
	});
}

function mostCommon(ids: (string | null)[]) {
	const counts = new Map<string, number>();
	for (const id of ids) if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
	return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Where a supply's spares wait: its first home's stock, else that home. */
async function stockOf(tx: Prisma.TransactionClient, variantId: string) {
	const home = await tx.supplyHome.findFirst({ where: { item: { variants: { some: { id: variantId } } } } });
	return home ? (home.stockPlaceId ?? home.placeId) : null;
}

export async function deleteBatch(userId: string, id: string) {
	const batch = await requireBatch(userId, id);
	await prisma.itemBatch.delete({ where: { id: batch.id } });
	return { ok: true as const };
}

/**
 * InUse → back on the shelf: a unit checked out for a trip comes back sealed, or
 * open if it was opened before it went. Guarded by its state inside a transaction
 * so two taps can't double-apply, and the trip's packing row lets go of it too, so
 * it stops showing as checked out there.
 */
export async function checkInUnit(userId: string, id: string) {
	return prisma.$transaction(async (tx) => {
		const unit = await tx.itemUnit.findUnique({ where: { id } });
		if (unit?.userId !== userId) throw new ApiError(404, "Unit not found");
		if (unit.state !== "InUse") throw new ApiError(409, "Unit is not InUse");
		await tx.essentialProvision.updateMany({ where: { unitId: unit.id }, data: { unitId: null } });
		return tx.itemUnit.update({ where: { id: unit.id }, data: { state: shelfState(unit), checkedOutAt: null, tripId: null } });
	});
}

/** The oldest units of a variant at a place (null: no place) in one state, first opened first. */
function unitsAt(tx: Prisma.TransactionClient, userId: string, variantId: string, placeId: string | null, state: "InStock" | "Open") {
	return tx.itemUnit.findMany({
		where: { userId, variantId, state, placeId, onItemId: null },
		orderBy: [{ openedAt: "asc" }, { id: "asc" }],
	});
}

/** A consumable variant you open: refills never are, and towels and devices aren't consumed. */
async function requireOpenable(userId: string, variantId: string) {
	const variant = await requireVariant(userId, variantId);
	if (variant.item.nature !== "Consumable") throw new ApiError(400, "Only consumables are opened");
	if (variant.isRefill) throw new ApiError(400, "A refill isn't opened; it refills an open bottle");
	return variant;
}

/**
 * The stored units to bring into use at a place: the place's own first, then its
 * spots', then those in its stock and the stock's spots. The stock is the one of
 * the supply's home at or around the place, else where the place restocks from
 * (its own setting, else the nearest parent's). `inScope` tells the first two
 * from the last.
 */
async function storedNear(tx: Prisma.TransactionClient, userId: string, variantId: string, placeId: string | null) {
	const [places, homes] = placeId
		? await Promise.all([
				tx.place.findMany({ where: { userId }, select: { id: true, parentId: true, restockFromId: true } }),
				tx.supplyHome.findMany({ where: { item: { variants: { some: { id: variantId } } } }, select: { placeId: true, stockPlaceId: true } }),
			])
		: [[], []];
	const byId = new Map(places.map((p) => [p.id, p]));
	const withSpots = (root: string) => {
		const scope = new Set([root]);
		for (let grew = true; grew;) {
			grew = false;
			for (const p of places)
				if (p.parentId && scope.has(p.parentId) && !scope.has(p.id)) {
					scope.add(p.id);
					grew = true;
				}
		}
		return scope;
	};
	const scope = placeId ? withSpots(placeId) : new Set<string>();
	let restock: string | null = null;
	for (let at = placeId; at && !restock; at = byId.get(at)?.parentId ?? null)
		restock = homes.find((h) => h.placeId === at)?.stockPlaceId ?? byId.get(at)?.restockFromId ?? null;
	const backup = restock ? [...withSpots(restock)].filter((id) => !scope.has(id)) : [];
	const units = await tx.itemUnit.findMany({
		where: { userId, variantId, state: "InStock", placeId: placeId ? { in: [...scope, ...backup] } : null },
		orderBy: { id: "asc" },
	});
	const rank = (u: { placeId: string | null }) => (u.placeId === placeId ? 0 : u.placeId && scope.has(u.placeId) ? 1 : 2);
	const sorted = units.sort((a, b) => rank(a) - rank(b));
	return Object.assign(sorted, { inScope: (u: { placeId: string | null }) => !placeId || rank(u) < 2 });
}

/**
 * Stored → in use (Open) at a place. With `fromPlaceId` one is brought from there;
 * otherwise it comes from the place or its spots. Returns how many are left
 * stored where it came from.
 */
export async function openUnit(userId: string, variantId: string, input: OpenUnitInput) {
	const variant = await requireOpenable(userId, variantId);
	if (input.placeId) await requirePlace(userId, input.placeId);
	return prisma.$transaction(async (tx) => {
		const near = input.fromPlaceId === undefined ? await storedNear(tx, userId, variant.id, input.placeId) : null;
		const [unit, ...rest] = near ?? (await unitsAt(tx, userId, variant.id, input.fromPlaceId ?? null, "InStock"));
		if (!unit) throw new ApiError(409, "None stored there to start");
		await tx.itemUnit.update({ where: { id: unit.id }, data: { state: "Open", openedAt: new Date(), placeId: input.placeId } });
		// Brought from where the place restocks from: say so, and count what's left there.
		const broughtFromId = near && !near.inScope(unit) ? unit.placeId : null;
		const left = broughtFromId ? rest.filter((u) => u.placeId === broughtFromId) : near ? rest.filter((u) => near.inScope(u)) : rest;
		return { unitId: unit.id, sealedLeft: left.length, broughtFromId };
	});
}

/**
 * Finish the in-use unit at a place: it's used up (Gone, logged in History). When
 * it was the only one in use there, the next stored one at the place or in its
 * spots comes into use in its place.
 */
export async function finishUnit(userId: string, variantId: string, input: FinishUnitInput) {
	const variant = await requireOpenable(userId, variantId);
	return prisma.$transaction(async (tx) => {
		const [unit, ...stillOpen] = await unitsAt(tx, userId, variant.id, input.placeId, "Open");
		if (!unit) throw new ApiError(409, "Nothing in use there to finish");
		const now = new Date();
		await tx.itemUnit.update({ where: { id: unit.id }, data: { state: "Gone", endedAt: now } });

		const stored = await storedNear(tx, userId, variant.id, input.placeId);
		const next = stillOpen.length === 0 ? stored[0] : undefined;
		// Started a moment after the finish, so History lists them in that order.
		if (next) await tx.itemUnit.update({ where: { id: next.id }, data: { state: "Open", openedAt: new Date(now.getTime() + 1), placeId: input.placeId } });
		// The next one came from where the place restocks from: the count is of what's left there.
		const broughtFromId = next && !stored.inScope(next) ? next.placeId : null;
		const rest = stored.slice(next ? 1 : 0);
		return {
			openedNext: !!next,
			stillOpen: stillOpen.length,
			sealedLeft: broughtFromId ? rest.filter((u) => u.placeId === broughtFromId).length : rest.filter((u) => stored.inScope(u)).length,
			broughtFromId,
		};
	});
}

/**
 * Refill the open bottle at a place from one of the product's refills (a pouch):
 * the refill is used up and the bottle stays open. The refill comes from
 * `fromPlaceId` when given, else from the same place.
 */
export async function refillUnit(userId: string, variantId: string, input: RefillUnitInput) {
	const variant = await requireOpenable(userId, variantId);
	const from = input.fromPlaceId === undefined ? input.placeId : input.fromPlaceId;
	return prisma.$transaction(async (tx) => {
		const bottle = await tx.itemUnit.count({ where: { userId, variantId: variant.id, state: "Open", placeId: input.placeId, onItemId: null } });
		if (!bottle) throw new ApiError(409, "Nothing in use there to refill");
		const refills = await tx.itemUnit.findMany({
			where: { userId, state: "InStock", variant: { itemId: variant.itemId, isRefill: true }, placeId: from },
			orderBy: { id: "asc" },
			select: { id: true },
		});
		if (refills.length === 0) throw new ApiError(409, "No refill there");
		await tx.itemUnit.update({ where: { id: refills[0].id }, data: { state: "Gone", endedAt: new Date() } });
		return { refillsLeft: refills.length - 1 };
	});
}

/**
 * "Use one": retire a single on-hand unit of the variant, from one place and in
 * one state when given. Picks the open one first, then a sealed one, then anything
 * else on hand (a dirty towel, and last a unit out on a trip), and marks it Gone,
 * in a transaction so two concurrent taps can't retire the same unit twice. 409s
 * when there's nothing left.
 */
export async function useOne(userId: string, variantId: string, input: UseOneInput) {
	const variant = await requireVariant(userId, variantId);
	return prisma.$transaction(async (tx) => {
		const units = await tx.itemUnit.findMany({
			// An undefined placeId or state leaves it out of the filter.
			where: { userId, variantId: variant.id, state: input.state ?? { not: "Gone" }, placeId: input.placeId, onItemId: null },
			orderBy: { id: "asc" },
			select: { id: true, state: true },
		});
		const rank = { Open: 0, InStock: 1, Dirty: 2, InUse: 3, Gone: 4 } as const;
		const [unit] = units.sort((a, b) => rank[a.state] - rank[b.state]);
		if (!unit) throw new ApiError(409, "Nothing on hand to use");
		return tx.itemUnit.update({
			where: { id: unit.id },
			data: { state: "Gone", endedAt: new Date() },
		});
	});
}

/**
 * Bulk launderable transition: move up to `count` units of a variant into `to`.
 * Dirtying pulls from clean (InStock) then in-use (InUse); washing pulls from Dirty.
 * Runs in a transaction and returns how many were actually moved (capped by stock).
 */
export async function bulkMarkUnits(userId: string, variantId: string, to: "InStock" | "InUse" | "Dirty", count: number) {
	const variant = await requireVariant(userId, variantId);
	const from: ("InStock" | "InUse" | "Dirty")[] = to === "Dirty" ? ["InStock", "InUse"] : to === "InStock" ? ["Dirty"] : ["InStock"];
	return prisma.$transaction(async (tx) => {
		const units = await tx.itemUnit.findMany({
			where: { userId, variantId: variant.id, state: { in: from } },
			take: count,
			orderBy: { id: "asc" },
			select: { id: true },
		});
		if (units.length > 0) {
			await tx.itemUnit.updateMany({
				where: { id: { in: units.map((u) => u.id) } },
				data: { state: to },
			});
		}
		return { updated: units.length };
	});
}

/**
 * Move up to `count` on-hand units of a variant from one place to another, the
 * sealed (InStock) ones first. Units out on a trip stay where they are. Returns
 * how many moved (capped by what's at the source).
 */
export async function moveUnits(userId: string, variantId: string, input: MoveUnitsInput) {
	const variant = await requireVariant(userId, variantId);
	await requirePlace(userId, input.toPlaceId);
	if (input.fromPlaceId === input.toPlaceId) return { updated: 0 };
	return prisma.$transaction(async (tx) => {
		const units = await tx.itemUnit.findMany({
			where: {
				userId,
				variantId: variant.id,
				placeId: input.fromPlaceId,
				state: input.states ? { in: input.states.filter((s) => s !== "Gone") } : { not: "Gone" },
				tripId: null,
				// One on a device goes with the device, not with the stock.
				onItemId: null,
			},
			orderBy: { id: "asc" },
			select: { id: true, state: true },
		});
		const rank = { InStock: 0, Open: 1, InUse: 2, Dirty: 3, Gone: 4 } as const;
		const moving = units.sort((a, b) => rank[a.state] - rank[b.state]).slice(0, input.count);
		if (moving.length > 0) {
			await tx.itemUnit.updateMany({
				where: { id: { in: moving.map((u) => u.id) } },
				data: { placeId: input.toPlaceId },
			});
		}
		return { updated: moving.length };
	});
}

/**
 * Replace a supply's homes. Top-level places are where life happens (Home, the
 * Dorm), so a supply has at most one home inside each, and its spares can wait
 * anywhere.
 */
export async function setHomes(userId: string, itemId: string, input: SetHomesInput) {
	const item = await prisma.item.findUnique({ where: { id: itemId }, select: { userId: true } });
	if (item?.userId !== userId) throw new ApiError(404, "Item not found");
	const places = await prisma.place.findMany({ where: { userId }, select: { id: true, name: true, parentId: true } });
	const byId = new Map(places.map((p) => [p.id, p]));
	const topOf = (id: string) => {
		let at = byId.get(id);
		while (at?.parentId) at = byId.get(at.parentId);
		return at;
	};
	const tops = new Set<string>();
	for (const home of input.homes) {
		for (const id of [home.placeId, home.stockPlaceId]) if (id && !byId.has(id)) throw new ApiError(404, "Place not found");
		const top = topOf(home.placeId)!;
		if (tops.has(top.id)) throw new ApiError(409, `Only one home in ${top.name}`);
		tops.add(top.id);
	}
	await prisma.$transaction([
		prisma.supplyHome.deleteMany({ where: { itemId } }),
		prisma.supplyHome.createMany({ data: input.homes.map((h) => ({ itemId, placeId: h.placeId, stockPlaceId: h.stockPlaceId ?? null })) }),
	]);
	return prisma.supplyHome.findMany({ where: { itemId }, select: { placeId: true, stockPlaceId: true } });
}

/** The section row that holds an item's own count (a pair of sheets is 2). */
const COUNTED = ["furniture", "gear", "electronic"] as const;
type Counted = (typeof COUNTED)[number];

/** An order row of a section's own table: the purchase a supply keeps as a batch. */
type OrderRow = {
	id: string;
	retailer: string;
	orderNumber: string | null;
	orderedAt: Date | null;
	quantity: number;
	unitPriceCents: number | null;
	listPriceCents: number | null;
	currency: string;
};

/** A section's order table, as one shape (they're the same apart from the owner column). */
function orderTable(tx: Prisma.TransactionClient, section: Counted) {
	const table = section === "furniture" ? tx.furnitureOrder : section === "gear" ? tx.gearOrder : tx.electronicOrder;
	const owner = section === "furniture" ? "furnitureId" : section === "gear" ? "gearId" : "electronicId";
	const delegate = table as unknown as typeof tx.gearOrder;
	return {
		find: (id: string) => delegate.findMany({ where: { [owner]: id } as { gearId: string } }) as Promise<OrderRow[]>,
		remove: (id: string) => delegate.deleteMany({ where: { [owner]: id } as { gearId: string } }),
		create: (id: string, row: Omit<OrderRow, "id">) => delegate.create({ data: { ...row, [owner]: id } as Prisma.GearOrderUncheckedCreateInput }),
	};
}

/**
 * A supply's purchases are its batches: each of the section's order rows becomes
 * one, with the same retailer, number, date and prices, and the rows go. Units
 * not yet from a batch are put in them, newest batch first, as far as each
 * batch's count goes (the ones still on hand are the ones bought last).
 */
async function ordersToBatches(
	tx: Prisma.TransactionClient,
	userId: string,
	section: Counted,
	source: { id: string; acquiredAt: Date | null },
	variantId: string,
) {
	const table = orderTable(tx, section);
	for (const o of await table.find(source.id))
		await tx.itemBatch.create({
			data: {
				quantity: o.quantity,
				acquiredAt: o.orderedAt ?? source.acquiredAt ?? new Date(),
				retailer: o.retailer,
				orderNumber: o.orderNumber,
				unitPriceCents: o.unitPriceCents,
				listPriceCents: o.listPriceCents,
				currency: o.currency,
				variantId,
				userId,
			},
		});
	await table.remove(source.id);

	const batches = await tx.itemBatch.findMany({
		where: { variantId },
		orderBy: { acquiredAt: "desc" },
		select: { id: true, quantity: true, _count: { select: { units: true } } },
	});
	const loose = await tx.itemUnit.findMany({ where: { variantId, batchId: null }, orderBy: { id: "asc" }, select: { id: true } });
	for (const batch of batches) {
		const take = loose.splice(0, Math.max(0, batch.quantity - batch._count.units));
		if (take.length) await tx.itemUnit.updateMany({ where: { id: { in: take.map((u) => u.id) } }, data: { batchId: batch.id } });
	}
}

/**
 * Change how an item outside Bathroom is tracked. A durable becomes a supply (a
 * duvet cover that goes through the wash, a screen protector that's used up):
 * each of its pieces becomes a unit where it sits (unplaced ones stay
 * unplaced), under one size, and the holdings go. One that's used up keeps its
 * purchases as batches, the way a supply is bought. Back to durable only while
 * none has been used up or taken on a trip, so no history is lost: its units
 * become holdings again where they are, its count follows them, and its
 * purchases become order rows again.
 */
export async function setNature(userId: string, itemId: string, nature: "Durable" | "Consumable" | "Launderable") {
	const item = await prisma.item.findUnique({
		where: { id: itemId },
		include: {
			holdings: true,
			variants: { include: { units: true, batches: true } },
			furniture: { select: { id: true, quantity: true, acquiredAt: true } },
			gear: { select: { id: true, quantity: true, acquiredAt: true } },
			electronic: { select: { id: true, quantity: true, acquiredAt: true } },
		},
	});
	if (item?.userId !== userId) throw new ApiError(404, "Item not found");
	const section = COUNTED.find((key) => item[key]);
	if (!section) throw new ApiError(400, "Only Home, Gear and Electronics items change this here");
	const source = item[section]!;
	if (item.nature === nature) return item;

	if (nature !== "Durable") {
		if (item.holdings.some((h) => h.state === "Out")) throw new ApiError(409, "Check it back in first");
		const placed = item.holdings.reduce((sum, h) => sum + h.quantity, 0);
		const pieces =
			item.nature === "Durable"
				? [
						...item.holdings.flatMap((h) => Array.from({ length: h.quantity }, () => h.placeId as string | null)),
						...Array.from({ length: Math.max(0, source.quantity - placed) }, () => null),
					]
				: [];
		return prisma.$transaction(async (tx) => {
			const variant = item.variants[0] ?? (await tx.itemVariant.create({ data: { itemId, order: rankAfter(null), isRefill: false } }));
			if (pieces.length)
				await tx.itemUnit.createMany({ data: pieces.map((placeId) => ({ state: "InStock" as const, variantId: variant.id, placeId, userId })) });
			await tx.holding.deleteMany({ where: { itemId } });
			if (nature === "Consumable") await ordersToBatches(tx, userId, section, source, variant.id);
			return tx.item.update({ where: { id: itemId }, data: { nature } });
		});
	}

	const units = item.variants.flatMap((v) => v.units);
	if (units.some((u) => u.state === "Gone" || u.tripId)) throw new ApiError(409, "Some have been used up or taken on a trip, so it stays a supply");
	const perPlace = new Map<string, number>();
	for (const u of units) if (u.placeId) perPlace.set(u.placeId, (perPlace.get(u.placeId) ?? 0) + 1);
	return prisma.$transaction(async (tx) => {
		// Its purchases go back to the section's order table; stock added by hand had none.
		const table = orderTable(tx, section);
		for (const b of item.variants.flatMap((v) => v.batches))
			if (b.retailer)
				await table.create(source.id, {
					retailer: b.retailer,
					orderNumber: b.orderNumber,
					orderedAt: b.acquiredAt,
					quantity: b.quantity,
					unitPriceCents: b.unitPriceCents,
					listPriceCents: b.listPriceCents,
					currency: b.currency,
				});
		await tx.itemUnit.deleteMany({ where: { variant: { itemId } } });
		await tx.itemVariant.deleteMany({ where: { itemId } });
		await tx.holding.createMany({ data: [...perPlace].map(([placeId, quantity]) => ({ itemId, placeId, quantity, state: "Stored" as const })) });
		const quantity = Math.max(1, units.length);
		if (section === "furniture") await tx.furniture.update({ where: { id: source.id }, data: { quantity } });
		else if (section === "gear") await tx.gear.update({ where: { id: source.id }, data: { quantity } });
		else await tx.electronic.update({ where: { id: source.id }, data: { quantity } });
		return tx.item.update({ where: { id: itemId }, data: { nature } });
	});
}
