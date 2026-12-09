import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";
import { rankAfter } from "@/lib/dnd/lexorank";
import { imagesCreate, imagesReplace } from "@/lib/item-images";

import type { CreateGearInput, EditGearInput, GearOrderInput } from "./schemas";
import { itemArchiveData } from "@/lib/domains/places/service";

/**
 * Server-side write logic for gear. Every mutating function takes the caller's
 * `userId` and 404s on a row it doesn't own, like the electronics service.
 */

async function requireGear(userId: string, id: string) {
	const gear = await prisma.gear.findUnique({ where: { id } });
	if (gear?.userId !== userId) throw new ApiError(404, "Item not found");
	return gear;
}

/** Next lexorank after the user's last gear item (appends to the list). */
async function nextGearRank(userId: string) {
	const last = await prisma.gear.findFirst({
		where: { userId },
		orderBy: { order: "desc" },
		select: { order: true },
	});
	return rankAfter(last?.order || null);
}

function orderData(o: GearOrderInput) {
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
function scalarData(input: EditGearInput) {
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

export async function createGear(userId: string, input: CreateGearInput) {
	return prisma.gear.create({
		data: {
			...scalarData(input),
			...itemArchiveData(input),
			name: input.name.trim(),
			kind: input.kind,
			quantity: input.quantity ?? 1,
			images: imagesCreate(input.images),
			orders: { create: (input.orders ?? []).map(orderData) },
			order: await nextGearRank(userId),
			user: { connect: { id: userId } },
		},
	});
}

export async function editGear(userId: string, id: string, input: EditGearInput) {
	const gear = await requireGear(userId, id);
	return prisma.gear.update({
		where: { id: gear.id },
		data: {
			...scalarData(input),
			...itemArchiveData(input, gear),
			images: input.images && imagesReplace(input.images),
			// Orders are sent whole and replace the old list.
			orders: input.orders && { deleteMany: {}, create: input.orders.map(orderData) },
		},
	});
}

export async function deleteGear(userId: string, id: string) {
	const gear = await requireGear(userId, id);
	await prisma.gear.delete({ where: { id: gear.id } });
	return { ok: true as const };
}

/** Drag-to-reorder: persist one item's new lexorank. */
export async function reorderGear(userId: string, id: string, order: string) {
	const gear = await requireGear(userId, id);
	await prisma.gear.update({ where: { id: gear.id }, data: { order } });
	return { ok: true as const };
}
