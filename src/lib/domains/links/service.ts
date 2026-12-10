import { HoldingState, ItemNature, MovementKind, UnitState } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";
import { anchorOf } from "@/lib/domains/places/anchor";
import { putUnits, requirePlaceName, tileInclude, totalUnits } from "@/lib/domains/places/holdings";

import type { AttachInput, PutOnInput } from "./schemas";

/**
 * How items belong together, across every app. An attached item can't be parted
 * from its host (the drives in a NAS, a case on a phone): it has no holdings of its
 * own and goes wherever the host goes, so attaching and detaching are Inventory's
 * (state). A set is things that go together but can be apart (a toothbrush, its
 * case and its charger): what they are, edited from each item (metadata).
 * One level only: an item with things attached is never attached itself.
 */

type Tx = Prisma.TransactionClient;

const sections = {
	clothing: true,
	electronic: true,
	gear: true,
	furniture: true,
	luggage: true,
	container: true,
	document: true,
	bathroomProduct: true,
} as const;

async function requireOwned(tx: Tx | typeof prisma, userId: string, itemId: string) {
	const item = await tx.item.findUnique({
		where: { id: itemId },
		include: {
			...sections,
			holdings: { orderBy: { since: "asc" } },
			attached: { select: { id: true } },
			unitsOn: { where: { state: UnitState.Open }, select: { id: true } },
		},
	});
	if (item?.userId !== userId) throw new ApiError(404, "Item not found");
	return item;
}

/**
 * Every item with what it needs to be named and drawn, its set and its host, and
 * the consumable units on hosts: the links' one read, for pickers, chips and rows.
 */
export async function getLinks(userId: string) {
	const [items, units] = await Promise.all([
		prisma.item.findMany({ where: { userId }, include: tileInclude }),
		prisma.itemUnit.findMany({
			where: { userId, state: UnitState.Open, onItemId: { not: null } },
			orderBy: { openedAt: "asc" },
			select: { id: true, onItemId: true, openedAt: true, variantId: true, variant: { select: { itemId: true } } },
		}),
	]);
	return {
		items,
		units: units.map(({ variant, onItemId, ...unit }) => ({ ...unit, hostId: onItemId!, itemId: variant.itemId })),
	};
}

/**
 * Attach items to a host. Each leaves its places (none may be checked out) and
 * rides with the host from now on; attaching to another host moves it there.
 */
export async function attach(userId: string, { itemIds, hostId }: AttachInput) {
	return prisma.$transaction(async (tx) => {
		const host = await requireOwned(tx, userId, hostId);
		if (host.nature !== ItemNature.Durable) throw new ApiError(400, "Supplies can't have things attached; attach to the thing they go on");
		if (host.attachedToId) throw new ApiError(400, "That's attached to something itself: attach to what it's on");
		const at = anchorOf(host.holdings);
		const toLabel = at ? (at.state === HoldingState.Out ? at.outTo : (await tx.place.findUnique({ where: { id: at.placeId } }))?.name) : null;
		let count = 0;
		for (const itemId of itemIds) {
			if (itemId === hostId) throw new ApiError(400, "Something can't be attached to itself");
			const item = await requireOwned(tx, userId, itemId);
			if (item.attachedToId === hostId) continue;
			if (item.nature !== ItemNature.Durable) throw new ApiError(400, "Supplies go on one at a time: put one on instead");
			if (item.attached.length || item.unitsOn.length) throw new ApiError(400, "It has things attached itself: detach those first");
			if (item.holdings.some((h) => h.state === HoldingState.Out)) throw new ApiError(400, "Some of it is checked out: check it in first");
			const from = anchorOf(item.holdings);
			const fromLabel = from ? (await tx.place.findUnique({ where: { id: from.placeId } }))?.name : null;
			await tx.holding.deleteMany({ where: { itemId } });
			await tx.item.update({ where: { id: itemId }, data: { attachedToId: hostId, attachedAt: new Date() } });
			await tx.movement.create({
				data: {
					kind: MovementKind.Attached,
					itemId,
					userId,
					hostId,
					quantity: totalUnits(item),
					fromPlaceId: from?.placeId ?? null,
					fromLabel: fromLabel ?? null,
					fromState: from?.state ?? null,
					toPlaceId: at && at.state !== HoldingState.Out ? at.placeId : null,
					toLabel: toLabel ?? null,
					toState: at?.state ?? null,
				},
			});
			count++;
		}
		return { ok: true as const, count };
	});
}

/** Detach an item from its host, to a place of its own: all of it goes there. */
export async function detach(userId: string, itemId: string, toPlaceId: string) {
	return prisma.$transaction(async (tx) => {
		const item = await requireOwned(tx, userId, itemId);
		if (!item.attachedToId) throw new ApiError(400, "It isn't attached to anything");
		const toLabel = await requirePlaceName(tx, userId, toPlaceId);
		const quantity = totalUnits(item);
		await putUnits(tx, item.id, toPlaceId, HoldingState.Stored, quantity);
		await tx.item.update({ where: { id: item.id }, data: { attachedToId: null, attachedAt: null } });
		await tx.movement.create({
			data: {
				kind: MovementKind.Detached,
				itemId: item.id,
				userId,
				hostId: item.attachedToId,
				quantity,
				toPlaceId,
				toLabel,
				toState: HoldingState.Stored,
			},
		});
		return { ok: true as const };
	});
}

/**
 * Put an item in another's set: a set of their own when neither has one, the
 * other's when only it has one, and both sets become one when they're in two.
 */
export async function joinSet(userId: string, itemId: string, withItemId: string) {
	if (itemId === withItemId) throw new ApiError(400, "Something can't go with itself");
	return prisma.$transaction(async (tx) => {
		const [item, other] = await Promise.all([requireOwned(tx, userId, itemId), requireOwned(tx, userId, withItemId)]);
		if (item.setId && item.setId === other.setId) return { setId: item.setId };
		if (!item.setId && !other.setId) {
			const set = await tx.itemSet.create({ data: { userId } });
			await tx.item.updateMany({ where: { id: { in: [item.id, other.id] } }, data: { setId: set.id } });
			return { setId: set.id };
		}
		if (!item.setId) {
			await tx.item.update({ where: { id: item.id }, data: { setId: other.setId } });
			return { setId: other.setId! };
		}
		if (!other.setId) {
			await tx.item.update({ where: { id: other.id }, data: { setId: item.setId } });
			return { setId: item.setId };
		}
		// Two sets: the other's members join this one.
		await tx.item.updateMany({ where: { setId: other.setId }, data: { setId: item.setId } });
		await tx.itemSet.delete({ where: { id: other.setId } });
		return { setId: item.setId };
	});
}

/** Take an item out of its set. A set left with one member is no set at all. */
export async function leaveSet(userId: string, itemId: string) {
	return prisma.$transaction(async (tx) => {
		const item = await requireOwned(tx, userId, itemId);
		if (!item.setId) return { ok: true as const };
		await tx.item.update({ where: { id: item.id }, data: { setId: null } });
		const left = await tx.item.count({ where: { setId: item.setId } });
		if (left <= 1) await tx.itemSet.delete({ where: { id: item.setId } });
		return { ok: true as const };
	});
}

/**
 * Put one unit of a consumable on a host (a screen protector on a phone): it's
 * in use (Open) there and leaves the stock, its place the host's. With `replace`,
 * the one of the same thing on the host now is used up first.
 */
export async function putOn(userId: string, input: PutOnInput) {
	return prisma.$transaction(async (tx) => {
		const host = await requireOwned(tx, userId, input.hostId);
		if (host.nature !== ItemNature.Durable) throw new ApiError(400, "It goes on a thing, not on a supply");
		if (host.attachedToId) throw new ApiError(400, "That's attached to something: put it on what it's attached to");
		const variant = await tx.itemVariant.findUnique({ where: { id: input.variantId }, include: { item: true } });
		if (variant?.item.userId !== userId) throw new ApiError(404, "Size not found");
		if (variant.item.nature !== ItemNature.Consumable || variant.isRefill) throw new ApiError(400, "Only a consumable goes on something");
		const unit = await tx.itemUnit.findFirst({
			where: { userId, variantId: variant.id, state: input.fromState, placeId: input.fromPlaceId, onItemId: null, tripId: null },
			orderBy: [{ openedAt: "asc" }, { id: "asc" }],
		});
		if (!unit) throw new ApiError(409, "None of those there");
		const now = new Date();
		if (input.replace ?? true)
			await tx.itemUnit.updateMany({
				where: { onItemId: host.id, state: UnitState.Open, variant: { itemId: variant.itemId } },
				data: { state: UnitState.Gone, endedAt: now },
			});
		// One already in use keeps the day it went into use: it's the one that's been on.
		await tx.itemUnit.update({
			where: { id: unit.id },
			data: {
				state: UnitState.Open,
				openedAt: unit.state === UnitState.Open ? (unit.openedAt ?? now) : new Date(now.getTime() + 1),
				onItemId: host.id,
				placeId: null,
			},
		});
		return { ok: true as const };
	});
}

/** Take a unit off its host: it's used up (it broke, or came off for good). */
export async function takeOff(userId: string, unitId: string) {
	const unit = await prisma.itemUnit.findUnique({ where: { id: unitId } });
	if (unit?.userId !== userId) throw new ApiError(404, "Unit not found");
	if (!unit.onItemId || unit.state !== UnitState.Open) throw new ApiError(400, "It isn't on anything");
	await prisma.itemUnit.update({ where: { id: unit.id }, data: { state: UnitState.Gone, endedAt: new Date() } });
	return { ok: true as const };
}
