import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";
import { resizeBatch } from "@/lib/domains/supplies/service";

import type { AddLineInput, EditHeaderInput, EditLineInput, LineRef } from "./schemas";

/**
 * Orders are kept where their items are: each app has its own order table, and a
 * bathroom line is a bought batch. These write them from the Orders app, every
 * call scoped by the caller's id.
 */

type Header = { retailer: string; orderNumber?: string | null; orderedAt?: Date | null };
const header = (h: Header) => ({ retailer: h.retailer, orderNumber: h.orderNumber || null, orderedAt: h.orderedAt ?? null });

/** Add an item to an order. An undated item takes the order's date as when it came. */
export async function addOrderLine(userId: string, input: AddLineInput) {
	const { app, itemId, quantity, packSize, unitPriceCents, listPriceCents } = input;
	const data = { ...header(input), quantity, unitPriceCents: unitPriceCents ?? null, listPriceCents: listPriceCents ?? null };
	const dated = input.orderedAt ?? null;
	switch (app) {
		case "closet": {
			const item = await prisma.clothing.findFirst({ where: { id: itemId, userId } });
			if (!item) throw new ApiError(404, "Item not found");
			if (dated && !item.acquiredAt) await prisma.clothing.update({ where: { id: item.id }, data: { acquiredAt: dated } });
			return prisma.clothingOrder.create({ data: { ...data, packSize: packSize ?? 1, clothingId: item.id } });
		}
		case "electronics": {
			const item = await prisma.electronic.findFirst({ where: { id: itemId, userId } });
			if (!item) throw new ApiError(404, "Item not found");
			if (dated && !item.acquiredAt) await prisma.electronic.update({ where: { id: item.id }, data: { acquiredAt: dated } });
			return prisma.electronicOrder.create({ data: { ...data, electronicId: item.id } });
		}
		case "gear": {
			const item = await prisma.gear.findFirst({ where: { id: itemId, userId } });
			if (!item) throw new ApiError(404, "Item not found");
			if (dated && !item.acquiredAt) await prisma.gear.update({ where: { id: item.id }, data: { acquiredAt: dated } });
			return prisma.gearOrder.create({ data: { ...data, gearId: item.id } });
		}
		case "home": {
			const item = await prisma.furniture.findFirst({ where: { id: itemId, userId } });
			if (!item) throw new ApiError(404, "Item not found");
			if (dated && !item.acquiredAt) await prisma.furniture.update({ where: { id: item.id }, data: { acquiredAt: dated } });
			return prisma.furnitureOrder.create({ data: { ...data, furnitureId: item.id } });
		}
	}
}

/** The delegate and owner filter for one app's lines. */
function lineTable(app: LineRef["app"], userId: string) {
	switch (app) {
		case "closet":
			return { table: prisma.clothingOrder, owned: { clothing: { userId } } };
		case "electronics":
			return { table: prisma.electronicOrder, owned: { electronic: { userId } } };
		case "gear":
			return { table: prisma.gearOrder, owned: { gear: { userId } } };
		case "home":
			return { table: prisma.furnitureOrder, owned: { furniture: { userId } } };
		case "bathroom":
			return null;
	}
}

async function requireBatch(userId: string, id: string) {
	const batch = await prisma.itemBatch.findFirst({ where: { id, userId } });
	if (!batch) throw new ApiError(404, "Line not found");
	return batch;
}

/**
 * A line's quantity and prices. A bathroom line's quantity is its units: more
 * adds sealed ones, fewer takes sealed ones off (see resizeBatch).
 */
export async function editOrderLine(userId: string, ref: LineRef, input: EditLineInput) {
	if (ref.app === "bathroom") {
		await requireBatch(userId, ref.id);
		if (input.quantity !== undefined) await resizeBatch(userId, ref.id, input.quantity);
		return prisma.itemBatch.update({ where: { id: ref.id }, data: { unitPriceCents: input.unitPriceCents, listPriceCents: input.listPriceCents } });
	}
	const { table, owned } = lineTable(ref.app, userId)!;
	// Every app's order table has the same line shape; only closet has packs.
	const delegate = table as unknown as typeof prisma.clothingOrder;
	const line = await delegate.findFirst({ where: { id: ref.id, ...(owned as object) } });
	if (!line) throw new ApiError(404, "Line not found");
	const { packSize, ...rest } = input;
	return delegate.update({ where: { id: line.id }, data: { ...rest, ...(ref.app === "closet" && packSize !== undefined && { packSize }) } });
}

/**
 * Take a line off its order. A bathroom batch stays as stock, just no longer
 * from an order (its units are still owned); any other line is deleted.
 */
export async function removeOrderLine(userId: string, ref: LineRef) {
	if (ref.app === "bathroom") {
		await requireBatch(userId, ref.id);
		await prisma.itemBatch.update({ where: { id: ref.id }, data: { retailer: null, orderNumber: null } });
		return { ok: true as const };
	}
	const { table, owned } = lineTable(ref.app, userId)!;
	const delegate = table as unknown as typeof prisma.clothingOrder;
	const { count } = await delegate.deleteMany({ where: { id: ref.id, ...(owned as object) } });
	if (!count) throw new ApiError(404, "Line not found");
	return { ok: true as const };
}

/** Give every line of an order a new retailer, number and date, in one go. */
export async function editOrderHeader(userId: string, input: EditHeaderInput) {
	const h = header(input);
	await prisma.$transaction(async (tx) => {
		for (const ref of input.lines) {
			if (ref.app === "bathroom") {
				const { count } = await tx.itemBatch.updateMany({
					where: { id: ref.id, userId },
					// A batch's date is when it came; an order with no date leaves it be.
					data: { retailer: h.retailer, orderNumber: h.orderNumber, ...(h.orderedAt && { acquiredAt: h.orderedAt }) },
				});
				if (!count) throw new ApiError(404, "Line not found");
				continue;
			}
			const where = { id: ref.id };
			const result =
				ref.app === "closet"
					? await tx.clothingOrder.updateMany({ where: { ...where, clothing: { userId } }, data: h })
					: ref.app === "electronics"
						? await tx.electronicOrder.updateMany({ where: { ...where, electronic: { userId } }, data: h })
						: ref.app === "gear"
							? await tx.gearOrder.updateMany({ where: { ...where, gear: { userId } }, data: h })
							: await tx.furnitureOrder.updateMany({ where: { ...where, furniture: { userId } }, data: h });
			if (!result.count) throw new ApiError(404, "Line not found");
		}
	});
	return { ok: true as const };
}
