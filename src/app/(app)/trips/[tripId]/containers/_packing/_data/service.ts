import { shelfState } from "@/app/(app)/bathroom/_data/schemas";
import { ApiError } from "@/lib/api/errors";
import { requireClothingProvision, requireEssentialProvision } from "@/lib/api/ownership";
import { prisma } from "@/lib/db.server";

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
 * to the provision (`bathroomUnitId`). An open one keeps its `openedAt`, so it
 * comes back open. Only valid for an un-checked-out Bathroom provision with stock.
 */
export async function checkOutEssentialProvisionUnit(userId: string, provisionId: string) {
	const provision = await requireEssentialProvision(userId, provisionId);
	if (provision.kind !== "Bathroom" || !provision.bathroomVariantId) throw new ApiError(400, "Only bathroom items can be checked out");
	if (provision.bathroomUnitId) throw new ApiError(409, "A unit is already checked out for this item");

	// Capture the narrowed (non-null) variant id for use inside the transaction closure.
	const variantId = provision.bathroomVariantId;
	return prisma.$transaction(async (tx) => {
		const unit =
			(await tx.bathroomUnit.findFirst({ where: { userId, variantId, state: "InStock" }, orderBy: { id: "asc" } })) ??
			(await tx.bathroomUnit.findFirst({ where: { userId, variantId, state: "Open" }, orderBy: { id: "asc" } }));
		if (!unit) throw new ApiError(409, "Nothing in stock to check out");
		await tx.bathroomUnit.update({
			where: { id: unit.id },
			data: {
				state: "InUse",
				checkedOutAt: new Date(),
				tripId: provision.tripId,
			},
		});
		await tx.essentialProvision.update({
			where: { id: provision.id },
			data: { bathroomUnitId: unit.id },
		});
		return { type: "success" as const, unitId: unit.id };
	});
}

/** Return a provision's checked-out unit to stock (reverses checkOut). */
export async function checkInEssentialProvisionUnit(userId: string, provisionId: string) {
	const provision = await requireEssentialProvision(userId, provisionId);
	if (!provision.bathroomUnitId) throw new ApiError(409, "No unit is checked out for this item");

	const unitId = provision.bathroomUnitId;
	return prisma.$transaction(async (tx) => {
		await tx.essentialProvision.update({
			where: { id: provision.id },
			data: { bathroomUnitId: null },
		});
		// Only return it to the shelf if it's still the checked-out (InUse) unit.
		const unit = await tx.bathroomUnit.findFirst({ where: { id: unitId, userId, state: "InUse" } });
		if (unit) await tx.bathroomUnit.update({ where: { id: unit.id }, data: { state: shelfState(unit), checkedOutAt: null, tripId: null } });
		return { type: "success" as const };
	});
}
