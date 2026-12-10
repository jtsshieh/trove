import { MovementKind, UnitState } from "@/generated/prisma/enums";

import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/db.server";

import { countNote, tallyTotal, unitsToRemove, type CountTally } from "./count-model";
import type { CountStockInput } from "./schemas";

/**
 * Save a stock count at a location: each supply's sizes come to the counted
 * numbers of in-use and spare units there. A correction, not a purchase or a
 * use: new units have no batch (nothing was bought), and ones that weren't there
 * leave without being used up (Gone, with no end date, so History doesn't read
 * "Used up"). Each supply that changed gets one "Counted" line in History. Units
 * away on a trip or put on a thing aren't counted, and aren't touched.
 */
export async function countStock(userId: string, input: CountStockInput) {
	const places = await prisma.place.findMany({ where: { userId }, select: { id: true, parentId: true, name: true } });
	const location = places.find((p) => p.id === input.locationId);
	if (!location) throw new ApiError(404, "Place not found");
	const scope = new Set([location.id]);
	for (let grew = true; grew;) {
		grew = false;
		for (const p of places)
			if (p.parentId && scope.has(p.parentId) && !scope.has(p.id)) {
				scope.add(p.id);
				grew = true;
			}
	}

	return prisma.$transaction(async (tx) => {
		let changed = 0;
		for (const supply of input.supplies) {
			if (!scope.has(supply.inUseAt) || !scope.has(supply.spareAt)) throw new ApiError(400, `New ones go somewhere in ${location.name}`);
			const item = await tx.item.findUnique({ where: { id: supply.itemId }, include: { variants: true } });
			if (item?.userId !== userId) throw new ApiError(404, "Supply not found");
			if (item.nature !== "Consumable") throw new ApiError(400, "Only supplies that are used up are counted here");

			const before: CountTally = { inUse: 0, spare: 0, refills: 0 };
			const after: CountTally = { inUse: 0, spare: 0, refills: 0 };
			const now = new Date();
			for (const size of supply.sizes) {
				const variant = item.variants.find((v) => v.id === size.variantId);
				if (!variant) throw new ApiError(404, "Size not found");
				const units = await tx.itemUnit.findMany({
					where: {
						userId,
						variantId: variant.id,
						state: { in: [UnitState.InStock, UnitState.Open] },
						placeId: { in: [...scope] },
						tripId: null,
						onItemId: null,
					},
					select: { id: true, state: true, batchId: true, placeId: true, openedAt: true },
				});
				const kinds = [
					{ state: UnitState.InStock, target: size.spare, at: supply.spareAt, key: variant.isRefill ? ("refills" as const) : ("spare" as const) },
					// A refill is never opened: what's in use is the bottle it refills.
					...(variant.isRefill ? [] : [{ state: UnitState.Open, target: size.inUse ?? 0, at: supply.inUseAt, key: "inUse" as const }]),
				];
				for (const { state, target, at, key } of kinds) {
					const have = units.filter((u) => u.state === state);
					before[key] += have.length;
					after[key] += target;
					if (target > have.length)
						await tx.itemUnit.createMany({
							data: Array.from({ length: target - have.length }, () => ({ state, variantId: variant.id, placeId: at, userId })),
						});
					else if (target < have.length) {
						const gone = unitsToRemove(have, have.length - target, at);
						await tx.itemUnit.updateMany({ where: { id: { in: gone.map((u) => u.id) } }, data: { state: UnitState.Gone, endedAt: null } });
					}
				}
			}

			const note = countNote(before, after);
			if (!note) continue;
			changed++;
			await tx.movement.create({
				data: {
					kind: MovementKind.Counted,
					at: now,
					quantity: tallyTotal(after),
					fromQuantity: tallyTotal(before),
					toQuantity: tallyTotal(after),
					itemId: item.id,
					toPlaceId: location.id,
					toLabel: location.name,
					reason: note,
					userId,
				},
			});
		}
		return { changed };
	});
}
