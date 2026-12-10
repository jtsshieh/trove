import { requireEssentialItems, requireEssentialProvision, requireTrip, requireTripEssentialGroup, requireTripEssentialGroupOnTrip } from "@/lib/api/ownership";
import { prisma } from "@/lib/db.server";
import { rankAfter } from "@/lib/dnd/lexorank";
import { ProvisionSection, type EssentialKind } from "@/generated/prisma/enums";

import { ApiError } from "@/lib/api/errors";
import { bottleFits, canDecant } from "@/lib/liquids-compliance";
import { bottleDescription } from "@/lib/packing-gear-tile";

import { essentialItemFk, essentialItemInclude } from "../../_data/essential-item";
import type {
	CreateEssentialProvisionsInput,
	CreateTripEssentialGroupInput,
	ImportEssentialGroupInput,
	MoveEssentialProvisionInput,
	RenameTripEssentialGroupInput,
	SetDecantInput,
} from "./schemas";

/**
 * Server-side write logic for the trip essentials board. Ownership is enforced here
 * via the shared API-layer guards (each mutating function takes the caller's
 * `userId` and 404s on a row it doesn't own), replacing the old next-safe-action
 * ownership middleware. No revalidatePath — the client invalidates the board query.
 */

/** Batch-add polymorphic items to a day or to the Universal section, optionally in a sub-group. */
export async function createEssentialProvisions(userId: string, tripId: string, { items, section, day, tripEssentialGroupId }: CreateEssentialProvisionsInput) {
	await requireTrip(userId, tripId);
	await requireEssentialItems(userId, items);
	if (tripEssentialGroupId) await requireTripEssentialGroupOnTrip(tripId, tripEssentialGroupId);

	if (section === ProvisionSection.Day && !day) {
		throw new ApiError(400, "A day is required for the Day section");
	}
	const placementDay = section === ProvisionSection.Day ? day! : null;

	const last = await prisma.essentialProvision.findFirst({
		where: { tripId },
		orderBy: { dayOrder: "desc" },
		select: { dayOrder: true },
	});

	let rank: string | null = last?.dayOrder ?? null;
	const data = items.map(({ kind, itemId }) => {
		rank = rankAfter(rank);
		return {
			tripId,
			...essentialItemFk(kind, itemId),
			section,
			day: placementDay,
			dayOrder: rank,
			tripEssentialGroupId: tripEssentialGroupId ?? null,
		};
	});
	await prisma.essentialProvision.createMany({ data });

	return {
		type: "success" as const,
		message: `Added ${data.length} item${data.length > 1 ? "s" : ""}`,
	};
}

/** Reorder a provision within its current bucket (app free-list or sub-group). */
export async function changeEssentialProvisionDayOrder(userId: string, provisionId: string, newOrder: string) {
	await requireEssentialProvision(userId, provisionId);

	await prisma.essentialProvision.update({
		where: { id: provisionId },
		data: { dayOrder: newOrder },
	});

	return { type: "success" as const, message: "Reordered" };
}

/** Move a provision into/out of a sub-group (within its app) + set its rank. */
export async function moveEssentialProvision(userId: string, provisionId: string, { tripEssentialGroupId, dayOrder }: MoveEssentialProvisionInput) {
	const provision = await requireEssentialProvision(userId, provisionId);
	if (tripEssentialGroupId) await requireTripEssentialGroupOnTrip(provision.tripId, tripEssentialGroupId);

	await prisma.essentialProvision.update({
		where: { id: provisionId },
		data: { tripEssentialGroupId: tripEssentialGroupId ?? null, dayOrder },
	});
	if (provision.tripEssentialGroupId !== (tripEssentialGroupId ?? null)) await dropIfEmpty(provision.tripEssentialGroupId);

	return { type: "success" as const, message: "Moved" };
}

/** Remove a single provision (one unit) from the trip. */
export async function deleteEssentialProvision(userId: string, provisionId: string) {
	const provision = await requireEssentialProvision(userId, provisionId);

	await prisma.essentialProvision.delete({ where: { id: provisionId } });
	await dropIfEmpty(provision.tripEssentialGroupId);

	return { type: "success" as const, message: "Removed" };
}

/**
 * Create a sub-group with its first members: on-trip provisions moved in and/or
 * catalog items added straight into it. Never empty — see the schema for why.
 */
export async function createTripEssentialGroup(userId: string, tripId: string, { name, provisionIds, items }: CreateTripEssentialGroupInput) {
	await requireTrip(userId, tripId);

	const owned = await prisma.essentialProvision.count({
		where: { id: { in: provisionIds }, tripId },
	});
	if (owned !== provisionIds.length) throw new ApiError(404, "Essential provision not found");
	await requireEssentialItems(userId, items);

	const last = await prisma.tripEssentialGroup.findFirst({
		where: { tripId },
		orderBy: { order: "desc" },
		select: { order: true },
	});
	let rank: string | null =
		(
			await prisma.essentialProvision.findFirst({
				where: { tripId },
				orderBy: { dayOrder: "desc" },
				select: { dayOrder: true },
			})
		)?.dayOrder ?? null;

	await prisma.$transaction(async (tx) => {
		const group = await tx.tripEssentialGroup.create({
			data: { name, order: rankAfter(last?.order), tripId },
		});
		if (provisionIds.length > 0) {
			await tx.essentialProvision.updateMany({
				where: { id: { in: provisionIds }, tripId },
				data: { tripEssentialGroupId: group.id },
			});
		}
		if (items.length > 0) {
			await tx.essentialProvision.createMany({
				data: items.map(({ kind, itemId }) => {
					rank = rankAfter(rank);
					return {
						tripId,
						...essentialItemFk(kind, itemId),
						section: ProvisionSection.Universal,
						day: null,
						dayOrder: rank,
						tripEssentialGroupId: group.id,
					};
				}),
			});
		}
	});

	return { type: "success" as const, message: "Group created" };
}

/** A sub-group left with no items has no app to show under, so it dissolves. */
async function dropIfEmpty(tripEssentialGroupId: string | null) {
	if (!tripEssentialGroupId) return;
	await prisma.tripEssentialGroup.deleteMany({
		where: { id: tripEssentialGroupId, provisions: { none: {} } },
	});
}

export async function renameTripEssentialGroup(userId: string, tripEssentialGroupId: string, { name }: RenameTripEssentialGroupInput) {
	const tripEssentialGroup = await requireTripEssentialGroup(userId, tripEssentialGroupId);

	await prisma.tripEssentialGroup.update({
		where: { id: tripEssentialGroup.id },
		data: { name },
	});

	return { type: "success" as const, message: "Renamed" };
}

/** Delete a sub-group. Its provisions ungroup (onDelete: SetNull) and stay on the trip. */
export async function deleteTripEssentialGroup(userId: string, tripEssentialGroupId: string) {
	const tripEssentialGroup = await requireTripEssentialGroup(userId, tripEssentialGroupId);

	// Provisions point at this group with onDelete: SetNull, so deleting the
	// group ungroups its items (they stay on the trip) rather than removing them.
	await prisma.tripEssentialGroup.delete({
		where: { id: tripEssentialGroup.id },
	});

	return { type: "success" as const, message: "Group removed" };
}

/** Import a premade essential-group template as a single on-trip sub-group. */
export async function importEssentialGroup(userId: string, tripId: string, { groupId }: ImportEssentialGroupInput) {
	await requireTrip(userId, tripId);

	const group = await prisma.essentialGroup.findFirst({
		where: { id: groupId, userId },
		include: { items: { include: essentialItemInclude } },
	});
	if (!group) throw new ApiError(404, "Essential group not found");
	if (group.items.length === 0) {
		return {
			type: "warning" as const,
			message: "That group is empty",
		};
	}

	const groupRank = rankAfter(
		(
			await prisma.tripEssentialGroup.findFirst({
				where: { tripId },
				orderBy: { order: "desc" },
				select: { order: true },
			})
		)?.order ?? null,
	);
	const tripGroup = await prisma.tripEssentialGroup.create({
		data: {
			name: group.name,
			order: groupRank,
			tripId,
			sourceGroupId: group.id,
		},
	});

	let provisionRank =
		(
			await prisma.essentialProvision.findFirst({
				where: { tripId },
				orderBy: { dayOrder: "desc" },
				select: { dayOrder: true },
			})
		)?.dayOrder ?? null;

	// The template's bottles come along, while this trip has a free one of each.
	const free = await freeBottles(userId, tripId);
	const data = group.items.map((item) => {
		provisionRank = rankAfter(provisionRank);
		const bottleId = item.decantContainerId;
		const decanted = bottleId != null && (free.get(bottleId) ?? 0) > 0;
		if (decanted) free.set(bottleId, free.get(bottleId)! - 1);
		return {
			tripId,
			...essentialItemFk(item.kind, polymorphicItemId(item)),
			section: ProvisionSection.Universal,
			day: null,
			dayOrder: provisionRank,
			tripEssentialGroupId: tripGroup.id,
			decantContainerId: decanted ? bottleId : null,
			fillMl: decanted ? item.fillMl : null,
		};
	});
	await prisma.essentialProvision.createMany({ data });

	return { type: "success" as const, message: `Imported ${group.name}` };
}

/** The polymorphic FK value carried by a group item, by its `kind`. */
function polymorphicItemId(item: {
	kind: EssentialKind;
	variantId: string | null;
	electronicId: string | null;
	documentId: string | null;
	gearId: string | null;
}): string {
	const ids: Record<EssentialKind, string | null> = {
		Bathroom: item.variantId,
		Electronic: item.electronicId,
		Document: item.documentId,
		Gear: item.gearId,
	};
	const id = ids[item.kind];
	if (!id) throw new ApiError(500, "Essential group item has no item");
	return id;
}

/**
 * The user's travel bottles that still have a free copy on this trip, by id:
 * each copy holds one product per trip, so a pair holds two.
 */
export async function freeBottles(userId: string, tripId: string, exceptProvisionId?: string): Promise<Map<string, number>> {
	const bottles = await prisma.container.findMany({
		where: { userId, type: "Bottle", archivedAt: null },
		select: { id: true, quantity: true, _count: { select: { decants: { where: { tripId, id: { not: exceptProvisionId } } } } } },
	});
	return new Map(bottles.map((b) => [b.id, Math.max(0, b.quantity - b._count.decants)]));
}

/**
 * Decant a toiletry into one of the user's travel bottles for this trip, or
 * take it back out (`containerId` null). Only a consumable liquid, gel or cream
 * goes in a bottle, only one that suits its form, and only a bottle with a free
 * copy on this trip. A trip sub-group imported from a template writes the
 * choice back to the template, so the next trip starts with it.
 */
export async function setDecant(userId: string, provisionId: string, { containerId, fillMl }: SetDecantInput) {
	const provision = await requireEssentialProvision(userId, provisionId);
	if (provision.decantOutAt) throw new ApiError(409, "Its bottle is checked out for this trip; check it back in first");

	let decant: { decantContainerId: string | null; fillMl: number | null } = { decantContainerId: null, fillMl: null };
	if (containerId) {
		const variant = provision.variantId
			? await prisma.itemVariant.findUnique({ where: { id: provision.variantId }, include: { item: { include: { bathroomProduct: true } } } })
			: null;
		const form = variant?.item.bathroomProduct?.form ?? null;
		if (provision.kind !== "Bathroom" || !variant || !canDecant(variant.item.nature, form)) {
			throw new ApiError(400, "Only a liquid, gel or cream that gets used up can be decanted");
		}
		const bottle = await prisma.container.findFirst({ where: { id: containerId, userId, type: "Bottle", archivedAt: null } });
		if (!bottle) throw new ApiError(404, "Bottle not found");
		if (!bottleFits(bottle, form)) throw new ApiError(400, `A ${bottleDescription(bottle)} isn't for a ${form!.toLowerCase()}`);
		const free = await freeBottles(userId, provision.tripId, provision.id);
		if ((free.get(bottle.id) ?? 0) < 1) throw new ApiError(409, "That bottle already holds something on this trip");
		decant = { decantContainerId: bottle.id, fillMl: fillMl ?? null };
	}

	await prisma.essentialProvision.update({ where: { id: provision.id }, data: decant });

	// Templates remember: the template this provision came in with decants it the same way.
	const group = provision.tripEssentialGroupId
		? await prisma.tripEssentialGroup.findUnique({ where: { id: provision.tripEssentialGroupId }, select: { sourceGroupId: true } })
		: null;
	if (group?.sourceGroupId && provision.variantId) {
		await prisma.essentialGroupItem.updateMany({ where: { groupId: group.sourceGroupId, variantId: provision.variantId }, data: decant });
	}

	return { type: "success" as const, message: containerId ? "Decanted" : "No longer decanted" };
}
