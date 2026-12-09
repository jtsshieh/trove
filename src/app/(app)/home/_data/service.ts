import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";
import { rankAfter } from "@/lib/dnd/lexorank";
import { imagesCreate, imagesReplace } from "@/lib/item-images";

import type { CreateFurnitureInput, EditFurnitureInput, FurnitureOrderInput } from "./schemas";
import { itemArchiveData } from "@/lib/domains/places/service";

/**
 * Server-side write logic for furniture. Every mutating function takes the caller's
 * `userId` and 404s on a row it doesn't own, like the electronics service.
 */

async function requireFurniture(userId: string, id: string) {
	const furniture = await prisma.furniture.findUnique({ where: { id } });
	if (furniture?.userId !== userId) throw new ApiError(404, "Item not found");
	return furniture;
}

/** Next lexorank after the user's last furniture item (appends to the list). */
async function nextFurnitureRank(userId: string) {
	const last = await prisma.furniture.findFirst({
		where: { userId },
		orderBy: { order: "desc" },
		select: { order: true },
	});
	return rankAfter(last?.order || null);
}

function orderData(o: FurnitureOrderInput) {
	return {
		retailer: o.retailer,
		orderNumber: o.orderNumber || null,
		orderedAt: o.orderedAt ?? null,
		quantity: o.quantity,
		unitPriceCents: o.unitPriceCents ?? null,
		listPriceCents: o.listPriceCents ?? null,
		currency: o.currency ?? "USD",
	};
}

/** Text fields saved as null when cleared, so an emptied field doesn't linger as "". */
const text = (value: string | null | undefined) => (value === undefined ? undefined : value?.trim() || null);

/** The columns create and edit write the same way. Undefined leaves a column alone on edit. */
function scalarData(input: EditFurnitureInput) {
	return {
		name: input.name?.trim(),
		kind: input.kind,
		brandName: text(input.brand),
		line: text(input.line),
		model: text(input.model),
		color: text(input.color),
		size: text(input.size),
		acquiredAt: input.acquiredAt,
		quantity: input.quantity,
		notes: text(input.notes),
	};
}

/** The piece another goes with must be the caller's own, and not itself. */
async function forPieceData(userId: string, forId: string | null | undefined, selfId?: string) {
	if (forId === undefined) return {};
	if (forId === null) return selfId ? { forPiece: { disconnect: true } } : {};
	if (forId === selfId) throw new ApiError(400, "A piece can't go with itself");
	await requireFurniture(userId, forId);
	return { forPiece: { connect: { id: forId } } };
}

export async function createFurniture(userId: string, input: CreateFurnitureInput) {
	return prisma.furniture.create({
		data: {
			...scalarData(input),
			...itemArchiveData(input),
			name: input.name.trim(),
			kind: input.kind,
			quantity: input.quantity ?? 1,
			images: imagesCreate(input.images),
			orders: { create: (input.orders ?? []).map(orderData) },
			order: await nextFurnitureRank(userId),
			...(await forPieceData(userId, input.forId)),
			user: { connect: { id: userId } },
		},
	});
}

export async function editFurniture(userId: string, id: string, input: EditFurnitureInput) {
	const furniture = await requireFurniture(userId, id);
	return prisma.furniture.update({
		where: { id: furniture.id },
		data: {
			...scalarData(input),
			...itemArchiveData(input, furniture),
			images: input.images && imagesReplace(input.images),
			...(await forPieceData(userId, input.forId, furniture.id)),
			// Orders are sent whole and replace the old list.
			orders: input.orders && { deleteMany: {}, create: input.orders.map(orderData) },
		},
	});
}

export async function deleteFurniture(userId: string, id: string) {
	const furniture = await requireFurniture(userId, id);
	await prisma.furniture.delete({ where: { id: furniture.id } });
	return { ok: true as const };
}

/** Drag-to-reorder: persist one item's new lexorank. */
export async function reorderFurniture(userId: string, id: string, order: string) {
	const furniture = await requireFurniture(userId, id);
	await prisma.furniture.update({ where: { id: furniture.id }, data: { order } });
	return { ok: true as const };
}
