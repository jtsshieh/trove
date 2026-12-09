import { cache } from "react";

import { generateBathroomName } from "@/lib/generate-bathroom-name";
import { getCurrentUserSafe } from "@/lib/auth";
import { prisma } from "@/lib/db.server";
import { type ComplianceItem, evaluateTripCarryOn } from "@/lib/liquids-compliance";
import { generatePackingGearName } from "@/lib/packing-gear-tile";

const variantInclude = {
	bathroomVariant: { include: { product: true } },
} as const;

// TSA 3-1-1 verdict for a trip's CARRY-ON bags: gathers every bathroom item packed
// into a carry-on (directly or via a container) and evaluates the liquids rule.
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
					essentialProvisions: {
						where: { kind: "Bathroom" },
						include: variantInclude,
					},
				},
			},
		},
	});

	return evaluateTripCarryOn(
		bags.map((bag) => {
			const provisions = [...bag.essentialProvisions, ...bag.containerProvisions.flatMap((cp) => cp.essentialProvisions)];
			const items: ComplianceItem[] = provisions
				.map((p) => p.bathroomVariant)
				.filter((v): v is NonNullable<typeof v> => v != null)
				.map((v) => ({
					id: v.id,
					name: [generateBathroomName(v.product), v.label].filter(Boolean).join(" · "),
					nature: v.product.nature,
					form: v.product.form,
					capacityMl: v.capacityMl,
				}));
			return {
				luggageProvisionId: bag.id,
				luggageName: generatePackingGearName(bag.luggage),
				items,
			};
		}),
	);
});
