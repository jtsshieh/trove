import { cache } from "react";

import { generateBathroomName } from "@/lib/generate-bathroom-name";
import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";
import { type ComplianceItem, type DecantBottle, evaluateTripCarryOn } from "@/lib/liquids-compliance";
import { generatePackingGearName } from "@/lib/packing-gear-tile";

import { freeBottles } from "../essentials/_data/service";

const variantInclude = {
	variant: { include: { item: { include: { bathroomProduct: true } } } },
	decantContainer: true,
} as const;

// TSA 3-1-1 verdict for a trip's CARRY-ON bags: gathers every bathroom item packed
// into a carry-on (directly or via a container) and evaluates the liquids rule.
// A decanted item counts as its bottle; a liquid over the limit is offered the
// smallest of the user's free travel bottles that suits it.
export const getCarryOnCompliance = cache(async (tripId: string) => {
	const user = await getCurrentUserSafe();
	const trip = await prisma.trip.findFirst({
		where: { id: tripId, userId: user.id },
		select: { id: true },
	});
	if (!trip) return null;

	const bags = await prisma.luggageProvision.findMany({
		where: { tripId, kind: "CarryOn" },
		include: {
			luggage: { select: { name: true, brandName: true, line: true } },
			essentialProvisions: { where: { kind: "Bathroom" }, include: variantInclude },
			containerProvisions: {
				include: {
					container: { select: { name: true, brandName: true, line: true } },
					essentialProvisions: {
						where: { kind: "Bathroom" },
						include: variantInclude,
					},
				},
			},
		},
	});

	const [bottles, free] = await Promise.all([
		prisma.container.findMany({ where: { userId: user.id, type: "Bottle", archivedAt: null } }),
		freeBottles(user.id, tripId),
	]);
	const decantBottles: DecantBottle[] = bottles.map((b) => ({
		id: b.id,
		name: generatePackingGearName(b),
		capacityMl: b.capacityMl,
		style: b.style,
		holds: b.holds,
		free: free.get(b.id) ?? 0,
	}));

	return evaluateTripCarryOn(
		bags.map((bag) => {
			const provisions = [
				...bag.essentialProvisions.map((p) => ({ ...p, container: null })),
				...bag.containerProvisions.flatMap((cp) => cp.essentialProvisions.map((p) => ({ ...p, container: generatePackingGearName(cp.container) }))),
			];
			const items: ComplianceItem[] = provisions.flatMap(({ id, variant: v, decantContainer: bottle, container }) => {
				const product = v?.item.bathroomProduct;
				if (!v || !product) return [];
				return [
					{
						// The provision, so a fix can decant this one.
						id,
						name: [generateBathroomName(product), v.label].filter(Boolean).join(" · "),
						nature: v.item.nature,
						form: product.form,
						capacityMl: v.capacityMl,
						bottle: bottle ? { name: generatePackingGearName(bottle), capacityMl: bottle.capacityMl } : null,
						container,
					},
				];
			});
			return {
				luggageProvisionId: bag.id,
				luggageName: generatePackingGearName(bag.luggage),
				items,
			};
		}),
		decantBottles,
	);
});
