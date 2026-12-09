import { MovementKind } from "@/generated/prisma/enums";
import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";
import { rankAfter } from "@/lib/dnd/lexorank";

import type { CreatePlaceInput, EditPlaceInput } from "./schemas";

export { defaultPlacesCreate } from "./defaults";

/**
 * A user's places (Home, Storage, Dorm…): where their things are kept. Every
 * function is scoped by the caller's id. Where items are is in holdings.ts.
 */

export function listPlaces(userId: string) {
	return prisma.place.findMany({ where: { userId }, orderBy: { order: "asc" } });
}

/** A place the caller owns; bathroom stock units pick one too. */
export async function requirePlace(userId: string, id: string) {
	const place = await prisma.place.findUnique({ where: { id } });
	if (place?.userId !== userId) throw new ApiError(404, "Place not found");
	return place;
}

/** Names are unique among siblings: two closets can't share a room, but Home and the Dorm can each have one. */
async function assertNameFree(userId: string, name: string, parentId: string | null, exceptId?: string) {
	const clash = await prisma.place.findFirst({ where: { userId, parentId, name } });
	if (clash && clash.id !== exceptId) throw new ApiError(409, `You already have a place called "${name}" there`);
}

/** A parent must be the caller's own, and a place can't sit inside itself or its own spots. */
async function assertParent(userId: string, parentId: string, movingId?: string) {
	let cursor: string | null = parentId;
	while (cursor) {
		if (cursor === movingId) throw new ApiError(400, "A place can't go inside itself");
		cursor = (await requirePlace(userId, cursor)).parentId;
	}
}

export async function createPlace(userId: string, input: CreatePlaceInput) {
	const parentId = input.parentId ?? null;
	if (parentId) await assertParent(userId, parentId);
	await assertNameFree(userId, input.name, parentId);
	const last = await prisma.place.findFirst({ where: { userId, parentId }, orderBy: { order: "desc" }, select: { order: true } });
	return prisma.place.create({ data: { name: input.name, order: rankAfter(last?.order), userId, parentId } });
}

export async function editPlace(userId: string, id: string, input: EditPlaceInput) {
	const place = await requirePlace(userId, id);
	const parentId = input.parentId === undefined ? place.parentId : input.parentId;
	if (input.parentId) await assertParent(userId, input.parentId, place.id);
	if (input.name !== undefined || input.parentId !== undefined) await assertNameFree(userId, input.name ?? place.name, parentId, place.id);
	if (input.restockFromId) {
		await requirePlace(userId, input.restockFromId);
		if (input.restockFromId === place.id) throw new ApiError(400, "A place can't restock from itself");
	}
	return prisma.place.update({
		where: { id: place.id },
		data: { name: input.name, order: input.order, parentId: input.parentId, restockFromId: input.restockFromId, icon: input.icon },
	});
}

/**
 * Delete a place and the spots inside it. What was kept there goes to `moveTo`
 * when given (in the same state, consumables too), else it has no place until
 * it's put somewhere; either way each holding is logged, so History shows where
 * things went.
 */
export async function deletePlace(userId: string, id: string, moveTo?: string) {
	const place = await requirePlace(userId, id);
	const all = await prisma.place.findMany({ where: { userId }, select: { id: true, parentId: true, name: true } });
	const doomed = new Set([place.id]);
	for (let grew = true; grew;) {
		grew = false;
		for (const p of all)
			if (p.parentId && doomed.has(p.parentId) && !doomed.has(p.id)) {
				doomed.add(p.id);
				grew = true;
			}
	}
	const target = moveTo ? await requirePlace(userId, moveTo) : null;
	if (target && doomed.has(target.id)) throw new ApiError(400, "Move them somewhere outside the place you're deleting");
	const nameOf = new Map(all.map((p) => [p.id, p.name]));
	const reason = `${place.name} was deleted`;

	await prisma.$transaction(async (tx) => {
		const holdings = await tx.holding.findMany({ where: { placeId: { in: [...doomed] }, item: { userId } } });
		for (const h of holdings) {
			if (target) {
				const match = await tx.holding.findFirst({ where: { itemId: h.itemId, placeId: target.id, state: h.state, outTo: h.outTo } });
				if (match) {
					await tx.holding.update({ where: { id: match.id }, data: { quantity: { increment: h.quantity } } });
					await tx.holding.delete({ where: { id: h.id } });
				} else await tx.holding.update({ where: { id: h.id }, data: { placeId: target.id } });
			}
			await tx.movement.create({
				data: {
					kind: MovementKind.Move,
					itemId: h.itemId,
					userId,
					quantity: h.quantity,
					reason,
					fromPlaceId: h.placeId,
					fromLabel: nameOf.get(h.placeId),
					fromState: h.state,
					toPlaceId: target?.id ?? null,
					toLabel: target?.name ?? null,
					toState: target ? h.state : null,
				},
			});
		}
		if (target) await tx.itemUnit.updateMany({ where: { userId, placeId: { in: [...doomed] } }, data: { placeId: target.id } });
		await tx.place.delete({ where: { id: place.id } });
	});
	return { ok: true as const };
}

/**
 * The archived write for an item: archiving keeps the original date when it's
 * already archived, and undefined leaves it as is.
 */
export function itemArchiveData(input: { archived?: boolean }, existing?: { archivedAt: Date | null }): { archivedAt?: Date | null } {
	if (input.archived === undefined) return {};
	return { archivedAt: input.archived ? (existing?.archivedAt ?? new Date()) : null };
}
