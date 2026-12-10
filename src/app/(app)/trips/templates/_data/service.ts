import { LexoRank } from "lexorank";

import { ApiError } from "@/lib/api/errors";
import { ownedEssentialItemPicks } from "@/lib/api/ownership";
import { prisma } from "@/lib/db.server";
import { rankAfter } from "@/lib/dnd/lexorank";
import { bottleFits, canDecant } from "@/lib/liquids-compliance";
import { bottleDescription } from "@/lib/packing-gear-tile";

import { essentialItemFk } from "../../[tripId]/_data/essential-item";
import type { CreateEssentialGroupInput, EditEssentialGroupInput, EssentialItemPick } from "./schemas";

/**
 * Server-side write logic for reusable Essential-group templates (relocated out of
 * the old essentials catalog). A template bundles polymorphic items — bathroom
 * variants, electronics, documents — that the trip board can import in one shot.
 * Ownership is enforced here (each mutating function takes the caller's `userId` and
 * 404s on a row it doesn't own).
 */

/** Sequential lexoranks for a list of items, starting from the middle. */
function sequentialRanks(count: number): string[] {
	let rank = LexoRank.middle();
	return Array.from({ length: count }, (_, i) => (i === 0 ? rank.toString() : (rank = rank.genNext()).toString()));
}

/** Loads an essential group, 404ing if it doesn't belong to `userId`. */
async function requireEssentialGroup(userId: string, id: string) {
	const group = await prisma.essentialGroup.findUnique({ where: { id } });
	if (group?.userId !== userId) throw new ApiError(404, "Group not found");
	return group;
}

type Decant = { decantContainerId: string | null; fillMl: number | null };

/**
 * The bottles the picks ask to be decanted into, checked like a trip's: only a
 * liquid, gel or cream that gets used up goes in one, only one that suits its
 * form, and a bottle holds one product per trip, so no more of them than the
 * user has. Keyed by variant id; a pick that says nothing about its bottle
 * (`decant` left out) isn't in it.
 */
async function pickedDecants(userId: string, picks: readonly EssentialItemPick[]): Promise<Map<string, Decant>> {
	const asked = picks.filter((p) => p.kind === "Bathroom" && p.decant !== undefined);
	const decants = new Map<string, Decant>();
	if (asked.length === 0) return decants;
	const [variants, bottles] = await Promise.all([
		prisma.itemVariant.findMany({
			where: { id: { in: asked.map((p) => p.itemId) }, item: { userId } },
			include: { item: { include: { bathroomProduct: true } } },
		}),
		prisma.container.findMany({ where: { userId, type: "Bottle", archivedAt: null } }),
	]);
	const used = new Map<string, number>();
	for (const pick of asked) {
		if (!pick.decant) {
			decants.set(pick.itemId, { decantContainerId: null, fillMl: null });
			continue;
		}
		const variant = variants.find((v) => v.id === pick.itemId);
		const form = variant?.item.bathroomProduct?.form ?? null;
		if (!variant || !canDecant(variant.item.nature, form)) throw new ApiError(400, "Only a liquid, gel or cream that gets used up can be decanted");
		const bottle = bottles.find((b) => b.id === pick.decant!.containerId);
		if (!bottle) throw new ApiError(404, "Bottle not found");
		if (!bottleFits(bottle, form)) throw new ApiError(400, `A ${bottleDescription(bottle)} isn't for a ${form!.toLowerCase()}`);
		const count = (used.get(bottle.id) ?? 0) + 1;
		if (count > bottle.quantity) throw new ApiError(409, "That bottle already holds something in this template");
		used.set(bottle.id, count);
		decants.set(pick.itemId, { decantContainerId: bottle.id, fillMl: pick.decant.fillMl ?? null });
	}
	return decants;
}

export async function createEssentialGroup(userId: string, input: CreateEssentialGroupInput) {
	const items = await ownedEssentialItemPicks(userId, input.items);
	if (items.length === 0) {
		throw new ApiError(400, "No valid items selected");
	}
	const decants = await pickedDecants(userId, items);

	const last = await prisma.essentialGroup.findFirst({
		where: { userId },
		orderBy: { order: "desc" },
		select: { order: true },
	});
	const ranks = sequentialRanks(items.length);

	return prisma.essentialGroup.create({
		data: {
			name: input.name,
			order: rankAfter(last?.order),
			user: { connect: { id: userId } },
			items: {
				create: items.map((pick, i) => ({
					...essentialItemFk(pick.kind, pick.itemId),
					...(pick.kind === "Bathroom" ? decants.get(pick.itemId) : undefined),
					order: ranks[i],
				})),
			},
		},
	});
}

export async function editEssentialGroup(userId: string, id: string, input: EditEssentialGroupInput) {
	const group = await requireEssentialGroup(userId, id);

	let items: EssentialItemPick[] | null = null;
	let picked = new Map<string, Decant>();
	if (input.items) {
		items = await ownedEssentialItemPicks(userId, input.items);
		picked = await pickedDecants(userId, items);
	}

	await prisma.$transaction(async (tx) => {
		if (input.name !== undefined) {
			await tx.essentialGroup.update({
				where: { id: group.id },
				data: { name: input.name },
			});
		}
		if (items) {
			// Items kept through the edit keep the bottle they're decanted into, unless the edit says otherwise.
			const kept = await tx.essentialGroupItem.findMany({
				where: { groupId: group.id, decantContainerId: { not: null } },
				select: { variantId: true, decantContainerId: true, fillMl: true },
			});
			const decants = new Map(kept.map((k) => [k.variantId, { decantContainerId: k.decantContainerId, fillMl: k.fillMl }]));
			for (const [variantId, decant] of picked) decants.set(variantId, decant);
			await tx.essentialGroupItem.deleteMany({ where: { groupId: group.id } });
			const ranks = sequentialRanks(items.length);
			if (items.length > 0) {
				await tx.essentialGroupItem.createMany({
					data: items.map((pick, i) => ({
						groupId: group.id,
						...essentialItemFk(pick.kind, pick.itemId),
						...(pick.kind === "Bathroom" ? decants.get(pick.itemId) : undefined),
						order: ranks[i],
					})),
				});
			}
		}
	});

	return { ok: true as const };
}

export async function deleteEssentialGroup(userId: string, id: string) {
	const group = await requireEssentialGroup(userId, id);
	await prisma.essentialGroup.delete({ where: { id: group.id } });
	return { ok: true as const };
}
