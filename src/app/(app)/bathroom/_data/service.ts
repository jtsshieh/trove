import { LexoRank } from "lexorank";

import type { Prisma } from "@/generated/prisma/client";

import { scanBathroom } from "@/lib/ai.server";
import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";
import { itemArchiveData, requirePlace } from "@/lib/domains/places/service";
import { imagesCreate, imagesReplace } from "@/lib/item-images";
import { rankAfter } from "@/lib/dnd/lexorank";
import { getObject } from "@/lib/storage.server";

import type {
	AddBathroomBatchInput,
	BathroomScanSuggestion,
	CreateBathroomProductInput,
	CreateBathroomTypeInput,
	CreateBathroomVariantInput,
	EditBathroomProductInput,
	EditBathroomTypeInput,
	EditBathroomVariantInput,
	FinishBathroomUnitInput,
	MoveBathroomUnitsInput,
	OpenBathroomUnitInput,
	RefillBathroomUnitInput,
	UseOneBathroomVariantInput,
} from "./schemas";
import { shelfState } from "./schemas";

/**
 * Server-side write logic for the bathroom domain. Ownership is enforced here
 * (every mutating function takes the caller's `userId` and 404s on a row it doesn't
 * own), mirroring the essentials/clothing services. Unit lifecycle transitions and
 * batch acquisition run inside `prisma.$transaction` so the unit ledger stays
 * consistent.
 */

/** Sequential lexoranks for a list of items, starting from the middle. */
function sequentialRanks(count: number): string[] {
	let rank = LexoRank.middle();
	return Array.from({ length: count }, (_, i) => (i === 0 ? rank.toString() : (rank = rank.genNext()).toString()));
}

/**
 * Connects a product to its (per-user) brand, creating it if the user doesn't own
 * it yet and tagging the brand with the `Bathroom` domain. Matched by the
 * `userId_name` composite so two users can own the same brand. Mirrors the clothing
 * `brandConnectOrCreate` but adds the domain so the brand picker can filter.
 */
function brandConnectOrCreate(userId: string, brand: string) {
	return {
		connectOrCreate: {
			where: { userId_name: { userId, name: brand } },
			create: {
				name: brand,
				inBathroom: true,
				user: { connect: { id: userId } },
			},
		},
	};
}

/**
 * Connects a product to its (per-user) type, creating it if the user doesn't own
 * it yet. Matched by the `userId_name` composite (per-user catalog).
 */
function typeConnectOrCreate(userId: string, type: string) {
	return {
		connectOrCreate: {
			where: { userId_name: { userId, name: type } },
			create: { name: type, user: { connect: { id: userId } } },
		},
	};
}

/**
 * Ensures the user's brand carries the `Bathroom` domain. `connectOrCreate` only
 * sets domains when it CREATES the brand — an existing Closet/Electronics brand
 * being reused for a bathroom product needs the domain pushed on separately.
 */
async function ensureBrandDomain(userId: string, brand: string) {
	const existing = await prisma.brand.findUnique({
		where: { userId_name: { userId, name: brand } },
		select: { inBathroom: true },
	});
	if (existing && !existing.inBathroom) {
		await prisma.brand.update({
			where: { userId_name: { userId, name: brand } },
			data: { inBathroom: true },
		});
	}
}

/** Next lexorank after the user's last product (appends to the catalog order). */
async function nextProductRank(userId: string) {
	const last = await prisma.bathroomProduct.findFirst({
		where: { userId },
		orderBy: { order: "desc" },
		select: { order: true },
	});
	return rankAfter(last?.order ?? null);
}

/** Loads a product, 404ing if it doesn't belong to `userId`. */
async function requireProduct(userId: string, id: string) {
	const product = await prisma.bathroomProduct.findUnique({ where: { id } });
	if (product?.userId !== userId) throw new ApiError(404, "Product not found");
	return product;
}

/** Loads a variant (with its product), 404ing if not owned by `userId`. */
async function requireVariant(userId: string, id: string) {
	const variant = await prisma.bathroomVariant.findUnique({
		where: { id },
		include: { product: true },
	});
	if (!variant || variant.product.userId !== userId) throw new ApiError(404, "Variant not found");
	return variant;
}

/** Loads a batch, 404ing if it doesn't belong to `userId`. */
async function requireBatch(userId: string, id: string) {
	const batch = await prisma.bathroomBatch.findUnique({ where: { id } });
	if (batch?.userId !== userId) throw new ApiError(404, "Batch not found");
	return batch;
}

/** The product another goes with must be the caller's own, and not itself. */
async function forProductData(userId: string, forId: string | null | undefined, selfId?: string) {
	if (forId === undefined) return {};
	if (forId === null) return selfId ? { forProduct: { disconnect: true } } : {};
	if (forId === selfId) throw new ApiError(400, "A product can't go with itself");
	await requireProduct(userId, forId);
	return { forProduct: { connect: { id: forId } } };
}

export async function createBathroomProduct(userId: string, input: CreateBathroomProductInput) {
	if (input.brand) await ensureBrandDomain(userId, input.brand);
	const forData = await forProductData(userId, input.forId);
	const order = await nextProductRank(userId);
	const variantRanks = sequentialRanks(input.variants.length);

	return prisma.bathroomProduct.create({
		data: {
			name: input.name,
			line: input.line || null,
			scent: input.scent || null,
			nature: input.nature,
			// Form is only meaningful for consumables; drop it for the rest.
			form: input.nature === "Consumable" ? (input.form ?? null) : null,
			notes: input.notes ?? null,
			sizeUnit: input.sizeUnit ?? null,
			images: imagesCreate(input.images),
			order,
			typeName: input.type ?? null,
			brandName: input.brand ?? null,
			user: { connect: { id: userId } },
			type: input.type ? typeConnectOrCreate(userId, input.type) : undefined,
			brand: input.brand ? brandConnectOrCreate(userId, input.brand) : undefined,
			...itemArchiveData(input),
			...forData,
			variants: {
				create: input.variants.map((v, i) => ({
					label: v.label ?? null,
					capacityMl: v.capacityMl ?? null,
					weightG: v.weightG ?? null,
					count: v.count ?? null,
					imageKey: v.imageKey ?? null,
					isRefill: v.isRefill ?? false,
					order: variantRanks[i],
				})),
			},
		},
		include: { variants: { orderBy: { order: "asc" } } },
	});
}

/**
 * LLM scan-to-fill: read one uploaded photo and suggest a product's
 * name/nature/form/type/brand. Loads the user's bathroom types + Bathroom-domain
 * brands as a taxonomy so the model prefers existing values, then calls the
 * best-effort `scanBathroom` (returns null on any failure so the form is simply
 * left blank for manual entry).
 */
export async function scanBathroomImage(userId: string, imageKey: string): Promise<{ suggestion: BathroomScanSuggestion | null }> {
	const [types, brands, { body, contentType }] = await Promise.all([
		prisma.bathroomType.findMany({
			where: { userId },
			select: { name: true },
			orderBy: { name: "asc" },
		}),
		prisma.brand.findMany({
			where: { userId, inBathroom: true },
			select: { name: true },
			orderBy: { name: "asc" },
		}),
		getObject(imageKey),
	]);

	const ext = contentType.split("/")[1] ?? "webp";
	const suggestion = await scanBathroom(body, ext, {
		types: types.map((t) => t.name),
		brands: brands.map((b) => b.name),
	});
	return { suggestion: (suggestion as BathroomScanSuggestion | null) ?? null };
}

export async function editBathroomProduct(userId: string, id: string, input: EditBathroomProductInput) {
	const product = await requireProduct(userId, id);
	if (input.brand) await ensureBrandDomain(userId, input.brand);

	const nature = input.nature ?? product.nature;
	const payload: Record<string, unknown> = {
		name: input.name,
		line: input.line === undefined ? undefined : input.line || null,
		scent: input.scent === undefined ? undefined : input.scent || null,
		nature: input.nature,
		notes: input.notes,
		sizeUnit: input.sizeUnit,
		images: input.images && imagesReplace(input.images),
		...itemArchiveData(input, product),
		...(await forProductData(userId, input.forId, product.id)),
	};
	// Keep `form` consistent with nature: only consumables carry one.
	if (input.form !== undefined || input.nature !== undefined) {
		payload.form = nature === "Consumable" ? (input.form ?? null) : null;
	}
	if (input.type !== undefined) {
		payload.typeName = input.type;
		payload.type = input.type ? typeConnectOrCreate(userId, input.type) : { disconnect: true };
	}
	if (input.brand !== undefined) {
		payload.brandName = input.brand;
		payload.brand = input.brand ? brandConnectOrCreate(userId, input.brand) : { disconnect: true };
	}

	return prisma.bathroomProduct.update({
		where: { id: product.id },
		data: payload,
		include: { variants: { orderBy: { order: "asc" } } },
	});
}

export async function deleteBathroomProduct(userId: string, id: string) {
	const product = await requireProduct(userId, id);
	await prisma.bathroomProduct.delete({ where: { id: product.id } });
	return { ok: true as const };
}

/** Drag-to-reorder: persist a single product's new lexorank in the catalog order. */
export async function reorderBathroomProduct(userId: string, id: string, order: string) {
	const product = await requireProduct(userId, id);
	await prisma.bathroomProduct.update({
		where: { id: product.id },
		data: { order },
	});
	return { ok: true as const };
}

/** Next lexorank after a product's last variant. */
async function nextVariantRank(productId: string) {
	const last = await prisma.bathroomVariant.findFirst({
		where: { productId },
		orderBy: { order: "desc" },
		select: { order: true },
	});
	return rankAfter(last?.order ?? null);
}

export async function addBathroomVariant(userId: string, productId: string, input: CreateBathroomVariantInput) {
	const product = await requireProduct(userId, productId);
	return prisma.bathroomVariant.create({
		data: {
			label: input.label ?? null,
			capacityMl: input.capacityMl ?? null,
			weightG: input.weightG ?? null,
			count: input.count ?? null,
			imageKey: input.imageKey ?? null,
			isRefill: input.isRefill ?? false,
			order: await nextVariantRank(product.id),
			product: { connect: { id: product.id } },
		},
	});
}

export async function editBathroomVariant(userId: string, id: string, input: EditBathroomVariantInput) {
	const variant = await requireVariant(userId, id);
	return prisma.bathroomVariant.update({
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

export async function deleteBathroomVariant(userId: string, id: string) {
	const variant = await requireVariant(userId, id);
	await prisma.bathroomVariant.delete({ where: { id: variant.id } });
	return { ok: true as const };
}

/** Drag-to-reorder a variant within its product. */
export async function reorderBathroomVariant(userId: string, id: string, order: string) {
	const variant = await requireVariant(userId, id);
	await prisma.bathroomVariant.update({
		where: { id: variant.id },
		data: { order },
	});
	return { ok: true as const };
}

/**
 * Acquire a batch of a variant. Creates the BathroomBatch AND inserts `quantity`
 * BathroomUnit rows (state = InStock), all in one transaction so the on-hand count
 * never reflects a half-applied acquisition.
 */
export async function addBathroomBatch(userId: string, variantId: string, input: AddBathroomBatchInput) {
	const variant = await requireVariant(userId, variantId);
	// New units go where the user picked; there's no silent default.
	const { placeId } = input;
	if (placeId) await requirePlace(userId, placeId);
	return prisma.$transaction(async (tx) => {
		const batch = await tx.bathroomBatch.create({
			data: {
				quantity: input.quantity,
				acquiredAt: input.acquiredAt ?? new Date(),
				retailer: input.retailer || null,
				orderNumber: input.orderNumber || null,
				unitPriceCents: input.unitPriceCents ?? null,
				variant: { connect: { id: variant.id } },
				user: { connect: { id: userId } },
			},
		});
		await tx.bathroomUnit.createMany({
			data: Array.from({ length: input.quantity }, () => ({
				state: "InStock" as const,
				variantId: variant.id,
				batchId: batch.id,
				placeId,
				userId,
			})),
		});
		return batch;
	});
}

export async function deleteBathroomBatch(userId: string, id: string) {
	const batch = await requireBatch(userId, id);
	await prisma.bathroomBatch.delete({ where: { id: batch.id } });
	return { ok: true as const };
}

/**
 * InUse → back on the shelf: a unit checked out for a trip comes back sealed, or
 * open if it was opened before it went. Guarded by its state inside a transaction
 * so two taps can't double-apply, and the trip's packing row lets go of it too, so
 * it stops showing as checked out there.
 */
export async function checkInBathroomUnit(userId: string, id: string) {
	return prisma.$transaction(async (tx) => {
		const unit = await tx.bathroomUnit.findUnique({ where: { id } });
		if (unit?.userId !== userId) throw new ApiError(404, "Unit not found");
		if (unit.state !== "InUse") throw new ApiError(409, "Unit is not InUse");
		await tx.essentialProvision.updateMany({ where: { bathroomUnitId: unit.id }, data: { bathroomUnitId: null } });
		return tx.bathroomUnit.update({ where: { id: unit.id }, data: { state: shelfState(unit), checkedOutAt: null, tripId: null } });
	});
}

/** The oldest units of a variant at a place (null: no place) in one state, first opened first. */
function unitsAt(tx: Prisma.TransactionClient, userId: string, variantId: string, placeId: string | null, state: "InStock" | "Open") {
	return tx.bathroomUnit.findMany({
		where: { userId, variantId, state, placeId },
		orderBy: [{ openedAt: "asc" }, { id: "asc" }],
	});
}

/** A consumable variant you open: refills never are, and towels and devices aren't consumed. */
async function requireOpenable(userId: string, variantId: string) {
	const variant = await requireVariant(userId, variantId);
	if (variant.product.nature !== "Consumable") throw new ApiError(400, "Only consumables are opened");
	if (variant.isRefill) throw new ApiError(400, "A refill isn't opened; it refills an open bottle");
	return variant;
}

/**
 * The stored units of a variant at a place or in its spots, the place's own
 * first: where the next one comes from when you start one or finish one. A
 * bottle kept in Home › Storage is still Home's to start.
 */
async function storedNear(tx: Prisma.TransactionClient, userId: string, variantId: string, placeId: string | null) {
	const places = placeId ? await tx.place.findMany({ where: { userId }, select: { id: true, parentId: true } }) : [];
	const scope = new Set(placeId ? [placeId] : []);
	for (let grew = true; grew;) {
		grew = false;
		for (const p of places)
			if (p.parentId && scope.has(p.parentId) && !scope.has(p.id)) {
				scope.add(p.id);
				grew = true;
			}
	}
	const units = await tx.bathroomUnit.findMany({
		where: { userId, variantId, state: "InStock", placeId: placeId ? { in: [...scope] } : null },
		orderBy: { id: "asc" },
	});
	return units.sort((a, b) => Number(b.placeId === placeId) - Number(a.placeId === placeId));
}

/**
 * Stored → in use (Open) at a place. With `fromPlaceId` one is brought from there;
 * otherwise it comes from the place or its spots. Returns how many are left
 * stored where it came from.
 */
export async function openBathroomUnit(userId: string, variantId: string, input: OpenBathroomUnitInput) {
	const variant = await requireOpenable(userId, variantId);
	if (input.placeId) await requirePlace(userId, input.placeId);
	return prisma.$transaction(async (tx) => {
		const [unit, ...rest] =
			input.fromPlaceId === undefined
				? await storedNear(tx, userId, variant.id, input.placeId)
				: await unitsAt(tx, userId, variant.id, input.fromPlaceId, "InStock");
		if (!unit) throw new ApiError(409, "None stored there to start");
		await tx.bathroomUnit.update({ where: { id: unit.id }, data: { state: "Open", openedAt: new Date(), placeId: input.placeId } });
		return { unitId: unit.id, sealedLeft: rest.length };
	});
}

/**
 * Finish the in-use unit at a place: it's used up (Gone, logged in History). When
 * it was the only one in use there, the next stored one at the place or in its
 * spots comes into use in its place.
 */
export async function finishBathroomUnit(userId: string, variantId: string, input: FinishBathroomUnitInput) {
	const variant = await requireOpenable(userId, variantId);
	return prisma.$transaction(async (tx) => {
		const [unit, ...stillOpen] = await unitsAt(tx, userId, variant.id, input.placeId, "Open");
		if (!unit) throw new ApiError(409, "Nothing in use there to finish");
		const now = new Date();
		await tx.bathroomUnit.update({ where: { id: unit.id }, data: { state: "Gone", endedAt: now } });

		const stored = await storedNear(tx, userId, variant.id, input.placeId);
		const next = stillOpen.length === 0 ? stored.shift() : undefined;
		// Started a moment after the finish, so History lists them in that order.
		if (next) await tx.bathroomUnit.update({ where: { id: next.id }, data: { state: "Open", openedAt: new Date(now.getTime() + 1), placeId: input.placeId } });
		return { openedNext: !!next, stillOpen: stillOpen.length, sealedLeft: stored.length };
	});
}

/**
 * Refill the open bottle at a place from one of the product's refills (a pouch):
 * the refill is used up and the bottle stays open. The refill comes from
 * `fromPlaceId` when given, else from the same place.
 */
export async function refillBathroomUnit(userId: string, variantId: string, input: RefillBathroomUnitInput) {
	const variant = await requireOpenable(userId, variantId);
	const from = input.fromPlaceId === undefined ? input.placeId : input.fromPlaceId;
	return prisma.$transaction(async (tx) => {
		const bottle = await tx.bathroomUnit.count({ where: { userId, variantId: variant.id, state: "Open", placeId: input.placeId } });
		if (!bottle) throw new ApiError(409, "Nothing in use there to refill");
		const refills = await tx.bathroomUnit.findMany({
			where: { userId, state: "InStock", variant: { productId: variant.productId, isRefill: true }, placeId: from },
			orderBy: { id: "asc" },
			select: { id: true },
		});
		if (refills.length === 0) throw new ApiError(409, "No refill there");
		await tx.bathroomUnit.update({ where: { id: refills[0].id }, data: { state: "Gone", endedAt: new Date() } });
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
export async function useOneBathroomVariant(userId: string, variantId: string, input: UseOneBathroomVariantInput) {
	const variant = await requireVariant(userId, variantId);
	return prisma.$transaction(async (tx) => {
		const units = await tx.bathroomUnit.findMany({
			// An undefined placeId or state leaves it out of the filter.
			where: { userId, variantId: variant.id, state: input.state ?? { not: "Gone" }, placeId: input.placeId },
			orderBy: { id: "asc" },
			select: { id: true, state: true },
		});
		const rank = { Open: 0, InStock: 1, Dirty: 2, InUse: 3, Gone: 4 } as const;
		const [unit] = units.sort((a, b) => rank[a.state] - rank[b.state]);
		if (!unit) throw new ApiError(409, "Nothing on hand to use");
		return tx.bathroomUnit.update({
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
export async function bulkMarkBathroomUnits(userId: string, variantId: string, to: "InStock" | "InUse" | "Dirty", count: number) {
	const variant = await requireVariant(userId, variantId);
	const from: ("InStock" | "InUse" | "Dirty")[] = to === "Dirty" ? ["InStock", "InUse"] : to === "InStock" ? ["Dirty"] : ["InStock"];
	return prisma.$transaction(async (tx) => {
		const units = await tx.bathroomUnit.findMany({
			where: { userId, variantId: variant.id, state: { in: from } },
			take: count,
			orderBy: { id: "asc" },
			select: { id: true },
		});
		if (units.length > 0) {
			await tx.bathroomUnit.updateMany({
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
export async function moveBathroomUnits(userId: string, variantId: string, input: MoveBathroomUnitsInput) {
	const variant = await requireVariant(userId, variantId);
	await requirePlace(userId, input.toPlaceId);
	if (input.fromPlaceId === input.toPlaceId) return { updated: 0 };
	return prisma.$transaction(async (tx) => {
		const units = await tx.bathroomUnit.findMany({
			where: { userId, variantId: variant.id, placeId: input.fromPlaceId, state: { not: "Gone" }, tripId: null },
			orderBy: { id: "asc" },
			select: { id: true, state: true },
		});
		const rank = { InStock: 0, Open: 1, InUse: 2, Dirty: 3, Gone: 4 } as const;
		const moving = units.sort((a, b) => rank[a.state] - rank[b.state]).slice(0, input.count);
		if (moving.length > 0) {
			await tx.bathroomUnit.updateMany({
				where: { id: { in: moving.map((u) => u.id) } },
				data: { placeId: input.toPlaceId },
			});
		}
		return { updated: moving.length };
	});
}

export async function createBathroomType(userId: string, input: CreateBathroomTypeInput) {
	return prisma.bathroomType.create({
		data: { name: input.name, category: input.category, userId },
	});
}

export async function editBathroomType(userId: string, name: string, input: EditBathroomTypeInput) {
	const renaming = input.name !== undefined && input.name !== name;
	const [, type] = await prisma.$transaction([
		// Keep the denormalized `typeName` on the user's products in sync.
		prisma.bathroomProduct.updateMany({
			where: { userId, typeName: name },
			data: renaming ? { typeName: input.name } : {},
		}),
		prisma.bathroomType.update({
			where: { userId_name: { userId, name } },
			data: { name: input.name, category: input.category },
		}),
	]);
	return type;
}

/** Delete a user's bathroom type; refuses if any product still uses it. */
export async function deleteBathroomType(userId: string, name: string) {
	const inUse = await prisma.bathroomProduct.count({
		where: { userId, typeName: name },
	});
	if (inUse > 0) throw new ApiError(409, `"${name}" is used by ${inUse} product(s)`);
	await prisma.bathroomType.delete({
		where: { userId_name: { userId, name } },
	});
	return { ok: true as const };
}
