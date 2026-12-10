import { z } from "zod";

import { HoldingState, UnitState } from "@/generated/prisma/enums";
import { ApiError } from "@/lib/api/errors";
import { requireTrip } from "@/lib/api/ownership";
import { prisma } from "@/lib/db.server";
import { applyTransition, requirePlaceName, tileInclude } from "@/lib/domains/places/holdings";
import { shelfState } from "@/lib/domains/supplies/schemas";

/**
 * Unpacking a trip: everything still out with it comes home at once. A durable
 * item checked out to the trip (in Inventory, or a decanted toiletry's travel
 * bottle) goes back to the place it was checked out from, and what's attached
 * to it rides along; a supply's unit checked out for the trip goes back on its
 * shelf, sealed or open as it left. Exceptions change one thing's fate: left
 * behind, used up, or put somewhere other than where it came from.
 */

/** What can happen to one thing when the trip is unpacked, besides going back where it came from. */
export const unpackFateSchema = z.discriminatedUnion("fate", [
	z.object({ key: z.string(), fate: z.literal("leftBehind") }),
	z.object({ key: z.string(), fate: z.literal("usedUp") }),
	z.object({ key: z.string(), fate: z.literal("moved"), toPlaceId: z.string() }),
]);

export const unpackSchema = z.object({
	/** Only the things that don't simply go back; everything else does. */
	exceptions: z.array(unpackFateSchema).max(500).default([]),
});

export type UnpackFate = z.infer<typeof unpackFateSchema>;
export type UnpackInput = z.input<typeof unpackSchema>;

const unitInclude = {
	variant: { include: { item: { include: tileInclude } } },
	place: { select: { id: true, name: true } },
} as const;

/** Everything out with the trip: durable holdings checked out to it, and supplies' units checked out for it. */
async function outWith(userId: string, trip: { id: string; name: string }) {
	const [holdings, units] = await Promise.all([
		prisma.holding.findMany({
			where: { state: HoldingState.Out, outTo: trip.name, item: { userId } },
			include: {
				place: { select: { id: true, name: true } },
				item: { include: { ...tileInclude, attached: { include: tileInclude } } },
			},
			orderBy: { since: "asc" },
		}),
		prisma.itemUnit.findMany({
			where: { userId, tripId: trip.id, state: UnitState.InUse },
			include: unitInclude,
			orderBy: { id: "asc" },
		}),
	]);
	return { holdings, units };
}

/**
 * The unpack sheet's read: each thing out with the trip, keyed for the
 * exceptions (`holding:<id>`, `unit:<id>`), with where it goes back to.
 */
export async function getTripOut(userId: string, tripId: string) {
	const trip = await requireTrip(userId, tripId);
	const { holdings, units } = await outWith(userId, trip);
	return {
		trip: { id: trip.id, name: trip.name, end: trip.end },
		holdings: holdings.map((h) => ({
			key: `holding:${h.id}`,
			kind: "holding" as const,
			quantity: h.quantity,
			returnTo: h.place,
			item: h.item,
		})),
		units: units.map((u) => ({
			key: `unit:${u.id}`,
			kind: "unit" as const,
			quantity: 1,
			returnTo: u.place,
			/** Opened before the trip, it comes back open. */
			opened: !!u.openedAt,
			variant: { id: u.variant.id, label: u.variant.label, capacityMl: u.variant.capacityMl, weightG: u.variant.weightG, count: u.variant.count },
			item: u.variant.item,
		})),
	};
}

export type TripOut = Awaited<ReturnType<typeof getTripOut>>;

/**
 * Bring everything home in one go, each thing logged once in History. With no
 * exceptions, each goes back where it came from. A unit with no place of its
 * own (never put anywhere) goes back unplaced.
 */
export async function unpackTrip(userId: string, tripId: string, { exceptions = [] }: UnpackInput) {
	const trip = await requireTrip(userId, tripId);
	const fates = new Map(exceptions.map((e) => [e.key, e]));
	const { holdings, units } = await outWith(userId, trip);
	const known = new Set([...holdings.map((h) => `holding:${h.id}`), ...units.map((u) => `unit:${u.id}`)]);
	for (const key of fates.keys()) if (!known.has(key)) throw new ApiError(409, "Something changed since you opened this; reload and try again");

	const back = `Back from ${trip.name}`;
	const counts = { back: 0, leftBehind: 0, usedUp: 0, moved: 0 };
	await prisma.$transaction(
		async (tx) => {
			for (const h of holdings) {
				const fate = fates.get(`holding:${h.id}`);
				const base = { itemId: h.itemId, holdingId: h.id, quantity: h.quantity };
				if (!fate) await applyTransition(tx, userId, { ...base, action: "checkIn", toPlaceId: h.placeId, reason: back });
				else if (fate.fate === "moved") await applyTransition(tx, userId, { ...base, action: "checkIn", toPlaceId: fate.toPlaceId, reason: back });
				else if (fate.fate === "usedUp") await applyTransition(tx, userId, { ...base, action: "usedUp", reason: `Used up on ${trip.name}` });
				else await applyTransition(tx, userId, { ...base, action: "missing", reason: `Left behind on ${trip.name}` });
				counts[fate?.fate ?? "back"] += 1;
			}
			const now = new Date();
			for (const unit of units) {
				const fate = fates.get(`unit:${unit.id}`);
				await tx.essentialProvision.updateMany({ where: { unitId: unit.id }, data: { unitId: null } });
				if (fate?.fate === "usedUp" || fate?.fate === "leftBehind") {
					// Gone either way: finished on the trip, or not coming back. It keeps the trip it went on.
					await tx.itemUnit.update({ where: { id: unit.id }, data: { state: UnitState.Gone, endedAt: now, checkedOutAt: null } });
				} else {
					const placeId = fate?.fate === "moved" ? fate.toPlaceId : unit.placeId;
					if (fate?.fate === "moved") await requirePlaceName(tx, userId, fate.toPlaceId);
					await tx.itemUnit.update({ where: { id: unit.id }, data: { state: shelfState(unit), checkedOutAt: null, tripId: null, placeId } });
				}
				counts[fate?.fate ?? "back"] += 1;
			}
			// Its bottles are home: the trip's decanted toiletries can change bottles again.
			await tx.essentialProvision.updateMany({ where: { tripId: trip.id, decantOutAt: { not: null } }, data: { decantOutAt: null } });
		},
		{ timeout: 30_000 },
	);
	return { ok: true as const, ...counts };
}
