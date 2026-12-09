import { LexoRank } from "lexorank";

import type { ClothingCategory } from "@/generated/prisma/enums";

import { scanClothing, type ClothingTaxonomy } from "@/lib/ai.server";
import { ApiError } from "@/lib/api/errors";
import { imagesCreate, imagesReplace, itemImagesInclude } from "@/lib/item-images";
import { prisma } from "@/lib/db.server";
import { rankAfter } from "@/lib/dnd/lexorank";
import { defaultSizeSystemFor } from "@/lib/sizes";
import { itemArchiveData } from "@/lib/domains/places/service";
import { getObject } from "@/lib/storage.server";

import { colors } from "../constants";
import type { ClothingOrderInput, ClothingScanSuggestion, CreateClothingInput, EditClothingInput } from "./schemas";

/**
 * Server-side write logic for clothing. Ownership is enforced here (every mutating
 * function takes the caller's `userId` and 404s on a row it doesn't own), replacing
 * the old next-safe-action ownership middleware.
 */

/**
 * Connects a piece to its (per-user) brand, creating it if the user doesn't own it
 * yet. Matched by the `userId_name` composite so two users can own the same brand.
 */
function brandConnectOrCreate(userId: string, brand: string) {
	return {
		connectOrCreate: {
			where: { userId_name: { userId, name: brand } },
			create: { name: brand, user: { connect: { id: userId } } },
		},
	};
}

/**
 * Connects a piece to its (per-user) type, creating it if the user doesn't own it
 * yet. A scanned type may be new, so its category is set on create.
 */
function typeConnectOrCreate(userId: string, type: string, typeCategory?: ClothingCategory) {
	return {
		connectOrCreate: {
			where: { userId_name: { userId, name: type } },
			create: {
				name: type,
				category: typeCategory ?? "Accessory",
				sizeSystem: defaultSizeSystemFor(typeCategory ?? "Accessory"),
				user: { connect: { id: userId } },
			},
		},
	};
}

/** What a saved piece comes back with: its photos and its orders, oldest first. */
const clothingInclude = { ...itemImagesInclude, orders: { orderBy: [{ orderedAt: "asc" as const }, { id: "asc" as const }] } };

function orderData(o: ClothingOrderInput) {
	return {
		retailer: o.retailer,
		orderNumber: o.orderNumber || null,
		orderedAt: o.orderedAt ?? null,
		quantity: o.quantity,
		packSize: o.packSize ?? 1,
		unitPriceCents: o.unitPriceCents ?? null,
		listPriceCents: o.listPriceCents ?? null,
		currency: o.currency ?? "USD",
	};
}

/** The lexorank that appends a new piece after the user's last wardrobe item. */
async function nextClothingOrder(userId: string): Promise<string> {
	const last = await prisma.clothing.findFirst({
		where: { userId },
		orderBy: { order: "desc" },
		select: { order: true },
	});
	return rankAfter(last?.order);
}

/** Persists one clothing row for `userId`, upserting its brand/type. */
async function persistClothing(userId: string, input: CreateClothingInput, order: string) {
	const { brandLine, color, colorName, colorHex, size, inseam, notes, acquiredAt, modifier, quantity, type, typeCategory, brand, images, orders } = input;
	return prisma.clothing.create({
		data: {
			// Denormalized display strings + the id relations (kept in sync).
			brandName: brand,
			typeName: type,
			brandLine,
			color,
			colorName: colorName || null,
			colorHex: colorHex?.toLowerCase() || null,
			size: size || null,
			inseam: inseam ?? null,
			notes: notes || null,
			acquiredAt: acquiredAt ?? null,
			...itemArchiveData(input),
			modifier,
			quantity: quantity ?? 1,
			images: imagesCreate(images),
			orders: { create: (orders ?? []).map(orderData) },
			order,
			user: { connect: { id: userId } },
			type: typeConnectOrCreate(userId, type, typeCategory),
			brand: brandConnectOrCreate(userId, brand),
		},
		include: clothingInclude,
	});
}

/** Loads a clothing row, 404ing if it doesn't belong to `userId`. */
async function requireClothing(userId: string, id: string) {
	const clothing = await prisma.clothing.findUnique({ where: { id } });
	if (clothing?.userId !== userId) throw new ApiError(404, "Clothing not found");
	return clothing;
}

export function createClothing(userId: string, input: CreateClothingInput) {
	return nextClothingOrder(userId).then((order) => persistClothing(userId, input, order));
}

export async function createClothingBatch(userId: string, items: CreateClothingInput[]) {
	// Pre-create the distinct brands/types up front. The concurrent creates below
	// each do a brand/type `connectOrCreate`; if two rows share the SAME new brand
	// or type they'd race and both try to insert it, violating the unique `name`
	// constraint (P2002). Seeding them first means every row just connects.
	const brandNames = [...new Set(items.map((i) => i.brand.trim()))].filter(Boolean);
	const typeMap = new Map<string, ClothingCategory>();
	for (const item of items) {
		const name = item.type.trim();
		if (name && !typeMap.has(name)) {
			typeMap.set(name, item.typeCategory ?? "Accessory");
		}
	}
	// (SQLite has no createMany skipDuplicates; empty-update upserts in one
	// transaction do the same: insert the missing ones, leave existing ones alone.)
	await prisma.$transaction([
		...brandNames.map((name) =>
			prisma.brand.upsert({
				where: { userId_name: { userId, name } },
				update: {},
				create: { name, userId },
			}),
		),
		...[...typeMap].map(([name, category]) =>
			prisma.clothingType.upsert({
				where: { userId_name: { userId, name } },
				update: {},
				create: { name, category, userId, sizeSystem: defaultSizeSystemFor(category) },
			}),
		),
	]);

	// Pre-compute one ascending lexorank per row (appended after the user's current
	// last piece) so the concurrent creates below don't collide on order.
	let rank = LexoRank.parse(await nextClothingOrder(userId));
	const orders = items.map((_, i) => (i === 0 ? rank.toString() : (rank = rank.genNext()).toString()));

	// Create independently so one bad row never rolls back the whole batch — the UI
	// keeps failed rows around (with their error) for a retry.
	const results = await Promise.all(
		items.map(async (item, index) => {
			try {
				await persistClothing(userId, item, orders[index]);
				return { index, ok: true as const };
			} catch (error) {
				console.error("createClothingBatch row failed", index, error);
				return { index, ok: false as const };
			}
		}),
	);

	const failed = results.filter((r) => !r.ok).map((r) => r.index);
	return { created: items.length - failed.length, failed };
}

export async function editClothing(userId: string, id: string, input: EditClothingInput) {
	const clothing = await requireClothing(userId, id);
	const { brandLine, color, colorName, colorHex, size, inseam, notes, acquiredAt, modifier, quantity, type, typeCategory, brand, images, orders } = input;

	const payload = {
		brandLine,
		color,
		// undefined leaves the field alone; null or "" clears it.
		colorName: colorName === undefined ? undefined : colorName || null,
		colorHex: colorHex === undefined ? undefined : colorHex?.toLowerCase() || null,
		size: size === undefined ? undefined : size || null,
		inseam,
		notes: notes === undefined ? undefined : notes || null,
		acquiredAt,
		...itemArchiveData(input, clothing),
		modifier,
		quantity,
	};
	if (images) {
		// The client sends the whole ordered set, so replace rather than diff.
		Object.assign(payload, { images: imagesReplace(images) });
	}
	if (orders) {
		Object.assign(payload, { orders: { deleteMany: {}, create: orders.map(orderData) } });
	}
	if (type) {
		Object.assign(payload, {
			typeName: type,
			type: typeConnectOrCreate(userId, type, typeCategory),
		});
	}
	if (brand) {
		Object.assign(payload, {
			brandName: brand,
			brand: brandConnectOrCreate(userId, brand),
		});
	}

	return prisma.clothing.update({ where: { id: clothing.id }, data: payload, include: clothingInclude });
}

export async function deleteClothing(userId: string, id: string) {
	const clothing = await requireClothing(userId, id);
	await prisma.clothing.delete({ where: { id: clothing.id } });
	return { ok: true as const };
}

/**
 * Drag-to-reorder a wardrobe piece. `order` is one lexorank scope per user; the
 * controlled @dnd-kit board computes the new rank from the piece's final neighbours
 * within its type group and sends it, so the server just validates ownership + sets it.
 */
export async function reorderClothing(userId: string, id: string, order: string) {
	const clothing = await requireClothing(userId, id);
	await prisma.clothing.update({
		where: { id: clothing.id },
		data: { order },
	});
	return { ok: true as const };
}

export async function scanClothingImage(userId: string, imageKey: string): Promise<{ suggestion: ClothingScanSuggestion | null }> {
	const [types, brands, { body, contentType }] = await Promise.all([
		prisma.clothingType.findMany({
			where: { userId },
			select: { name: true, category: true },
			orderBy: { name: "asc" },
		}),
		prisma.brand.findMany({
			where: { userId },
			select: { name: true },
			orderBy: { name: "asc" },
		}),
		getObject(imageKey),
	]);

	const taxonomy: ClothingTaxonomy = {
		types: types.map((t) => ({ name: t.name, category: t.category })),
		brands: brands.map((b) => b.name),
		colors,
	};

	const ext = contentType.split("/")[1] ?? "webp";
	const suggestion = await scanClothing(body, ext, taxonomy);
	return { suggestion: (suggestion as ClothingScanSuggestion | null) ?? null };
}
