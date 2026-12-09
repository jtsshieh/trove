import { LexoRank } from "lexorank";

import type { Prisma } from "@/generated/prisma/client";

import { scanBathroom } from "@/lib/ai.server";
import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";
import { itemArchiveData, requirePlace } from "@/lib/domains/places/service";
import { imagesCreate, imagesReplace } from "@/lib/item-images";
import { rankAfter } from "@/lib/dnd/lexorank";
import { getObject } from "@/lib/storage.server";
import { addVariant } from "@/lib/domains/supplies/service";

import type { BathroomScanSuggestion, CreateBathroomProductInput, CreateBathroomTypeInput, EditBathroomProductInput, EditBathroomTypeInput } from "./schemas";
import type {
	AddBatchInput,
	CreateVariantInput,
	EditVariantInput,
	FinishUnitInput,
	MoveUnitsInput,
	OpenUnitInput,
	RefillUnitInput,
	UseOneInput,
} from "@/lib/domains/supplies/schemas";
import { shelfState } from "@/lib/domains/supplies/schemas";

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

/** A product's row in the item registry, which holds its sizes and how it's tracked. */
async function itemOf(tx: Pick<typeof prisma, "item">, productId: string) {
	const item = await tx.item.findUnique({ where: { bathroomProductId: productId } });
	if (!item) throw new ApiError(500, "Product has no item row");
	return item;
}

/** A product as the catalog reads it: its item's nature and sizes, flat. */
async function productWithVariants(tx: Pick<typeof prisma, "bathroomProduct">, id: string) {
	const { item, ...product } = await tx.bathroomProduct.findUniqueOrThrow({
		where: { id },
		include: { item: { select: { nature: true, variants: { orderBy: { order: "asc" } } } } },
	});
	return { ...product, nature: item!.nature, variants: item!.variants };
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

	return prisma.$transaction(async (tx) => {
		const product = await tx.bathroomProduct.create({
			data: {
				name: input.name,
				line: input.line || null,
				scent: input.scent || null,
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
			},
		});
		// The registry row (made by a trigger) carries its nature and sizes.
		const item = await itemOf(tx, product.id);
		await tx.item.update({
			where: { id: item.id },
			data: {
				nature: input.nature,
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
		});
		return productWithVariants(tx, product.id);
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

	const item = await itemOf(prisma, product.id);
	const nature = input.nature ?? item.nature;
	const payload: Record<string, unknown> = {
		name: input.name,
		line: input.line === undefined ? undefined : input.line || null,
		scent: input.scent === undefined ? undefined : input.scent || null,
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

	return prisma.$transaction(async (tx) => {
		await tx.bathroomProduct.update({ where: { id: product.id }, data: payload });
		if (input.nature) await tx.item.update({ where: { id: item.id }, data: { nature: input.nature } });
		return productWithVariants(tx, product.id);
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

/** Add a size to a product. */
export async function addBathroomVariant(userId: string, productId: string, input: CreateVariantInput) {
	const product = await requireProduct(userId, productId);
	const item = await itemOf(prisma, product.id);
	return addVariant(userId, item.id, input);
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
