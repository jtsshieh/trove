import { shelfState } from "@/lib/domains/supplies/schemas";
import { ApiError } from "@/lib/api/errors";
import { requireClothingProvision, requireEssentialProvision } from "@/lib/api/ownership";
import { prisma } from "@/lib/db.server";
import { applyTransition } from "@/lib/domains/places/holdings";
import { generateBathroomName } from "@/lib/generate-bathroom-name";
import { bottleDescription, generatePackingGearName } from "@/lib/packing-gear-tile";

import type { MarkClothingProvisionPackedInput, MarkEssentialProvisionPackedInput } from "./schemas";

/**
 * Server-side write logic for the container packing board. Ownership is enforced
 * here via the shared API-layer guards (each mutating function takes the caller's
 * `userId` and 404s on a row it doesn't own), replacing the old next-safe-action
 * ownership middleware. No revalidatePath — the client invalidates the board query.
 */

/** Toggle a clothing provision's packed flag. */
export async function markClothingProvisionPacked(userId: string, provisionId: string, { packed }: MarkClothingProvisionPackedInput) {
	await requireClothingProvision(userId, provisionId);

	await prisma.clothingProvision.update({
		where: { id: provisionId },
		data: { packed },
	});

	return {
		type: "success" as const,
		message: "Clothing provision successfully updated",
	};
}

/** Toggle an essential provision's packed flag. */
export async function markEssentialProvisionPacked(userId: string, provisionId: string, { packed }: MarkEssentialProvisionPackedInput) {
	await requireEssentialProvision(userId, provisionId);

	await prisma.essentialProvision.update({
		where: { id: provisionId },
		data: { packed },
	});

	return {
		type: "success" as const,
		message: "Essential provision successfully updated",
	};
}

/**
 * At the packing stage, check out one unit of a bathroom essential for this trip:
 * a sealed one, else the open one, goes InUse (recording the trip) and is linked
 * to the provision (`unitId`). An open one keeps its `openedAt`, so it
 * comes back open. Only valid for an un-checked-out Bathroom provision with stock.
 */
export async function checkOutEssentialProvisionUnit(userId: string, provisionId: string) {
	const provision = await requireEssentialProvision(userId, provisionId);
	if (provision.decantContainerId) return checkOutDecantBottle(userId, provision);
	if (provision.kind !== "Bathroom" || !provision.variantId) throw new ApiError(400, "Only bathroom items can be checked out");
	if (provision.unitId) throw new ApiError(409, "A unit is already checked out for this item");

	// Capture the narrowed (non-null) variant id for use inside the transaction closure.
	const variantId = provision.variantId;
	return prisma.$transaction(async (tx) => {
		const unit =
			(await tx.itemUnit.findFirst({ where: { userId, variantId, state: "InStock" }, orderBy: { id: "asc" } })) ??
			(await tx.itemUnit.findFirst({ where: { userId, variantId, state: "Open", onItemId: null }, orderBy: { id: "asc" } }));
		if (!unit) throw new ApiError(409, "Nothing in stock to check out");
		await tx.itemUnit.update({
			where: { id: unit.id },
			data: {
				state: "InUse",
				checkedOutAt: new Date(),
				tripId: provision.tripId,
			},
		});
		await tx.essentialProvision.update({
			where: { id: provision.id },
			data: { unitId: unit.id },
		});
		return { type: "success" as const, unitId: unit.id };
	});
}

/** Return a provision's checked-out unit to stock (reverses checkOut). */
export async function checkInEssentialProvisionUnit(userId: string, provisionId: string) {
	const provision = await requireEssentialProvision(userId, provisionId);
	if (provision.decantOutAt) return checkInDecantBottle(userId, provision);
	if (!provision.unitId) throw new ApiError(409, "No unit is checked out for this item");

	const unitId = provision.unitId;
	return prisma.$transaction(async (tx) => {
		await tx.essentialProvision.update({
			where: { id: provision.id },
			data: { unitId: null },
		});
		// Only return it to the shelf if it's still the checked-out (InUse) unit.
		const unit = await tx.itemUnit.findFirst({ where: { id: unitId, userId, state: "InUse" } });
		if (unit) await tx.itemUnit.update({ where: { id: unit.id }, data: { state: shelfState(unit), checkedOutAt: null, tripId: null } });
		return { type: "success" as const };
	});
}

type ProvisionWithTrip = Awaited<ReturnType<typeof requireEssentialProvision>>;

/** The bottle a provision is decanted into, with its registry row and where its copies are. */
async function decantBottle(userId: string, containerId: string) {
	const bottle = await prisma.container.findFirst({
		where: { id: containerId, userId },
		include: { item: { include: { holdings: { orderBy: { since: "asc" } } } } },
	});
	if (!bottle?.item) throw new ApiError(404, "Bottle not found");
	return { ...bottle, item: bottle.item };
}

/**
 * A decanted toiletry travels in its bottle: checking it out for the trip sends
 * one copy of the bottle Out with the trip in Places ("Filled 60 mL of
 * Toleriane Cleanser for Tokyo"). The product itself stays home, and none of
 * its units are checked out or used up.
 */
async function checkOutDecantBottle(userId: string, provision: ProvisionWithTrip) {
	if (provision.decantOutAt) throw new ApiError(409, "Its bottle is already checked out for this trip");
	const bottle = await decantBottle(userId, provision.decantContainerId!);
	const stored = bottle.item.holdings.find((h) => h.state === "Stored");
	if (!stored) throw new ApiError(409, `Put the ${generatePackingGearName(bottle)} somewhere in Inventory first, so it has somewhere to come back to`);

	const variant = provision.variantId
		? await prisma.itemVariant.findUnique({ where: { id: provision.variantId }, include: { item: { include: { bathroomProduct: true } } } })
		: null;
	const product = variant?.item.bathroomProduct;
	const what = product ? generateBathroomName({ ...product, brandName: null }) : "it";
	const fill = provision.fillMl ? `${Math.round(provision.fillMl)} mL of ${what}` : `the ${bottleDescription(bottle)} with ${what}`;

	return prisma.$transaction(async (tx) => {
		await applyTransition(tx, userId, {
			action: "checkOut",
			itemId: bottle.item.id,
			holdingId: stored.id,
			quantity: 1,
			outTo: provision.trip.name,
			dueAt: provision.trip.end,
			reason: `Filled ${fill} for ${provision.trip.name}`,
		});
		await tx.essentialProvision.update({ where: { id: provision.id }, data: { decantOutAt: new Date() } });
		return { type: "success" as const, unitId: null };
	});
}

/** Bring a decanted toiletry's bottle back from the trip, to where it was kept. */
async function checkInDecantBottle(userId: string, provision: ProvisionWithTrip) {
	// A bottle deleted while out leaves nothing to bring back.
	const bottle = provision.decantContainerId ? await decantBottle(userId, provision.decantContainerId) : null;
	const out = bottle?.item.holdings.find((h) => h.state === "Out" && h.outTo === provision.trip.name);
	return prisma.$transaction(async (tx) => {
		await tx.essentialProvision.update({ where: { id: provision.id }, data: { decantOutAt: null } });
		// Already brought back from Inventory: nothing left to move.
		if (bottle && out) {
			await applyTransition(tx, userId, {
				action: "checkIn",
				itemId: bottle.item.id,
				holdingId: out.id,
				quantity: 1,
				toPlaceId: out.placeId,
				reason: `Back from ${provision.trip.name}`,
			});
		}
		return { type: "success" as const };
	});
}
