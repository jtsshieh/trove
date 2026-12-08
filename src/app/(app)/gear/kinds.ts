import { CupSoda, Glasses, Luggage, Package, Umbrella, type LucideIcon } from "lucide-react";

import { GearKind } from "@/generated/prisma/enums";

/** Each kind's name, heading and the icon that stands in for a missing photo. */
export const KIND_META: Record<GearKind, { label: string; plural: string; icon: LucideIcon }> = {
	[GearKind.Drinkware]: { label: "Drinkware", plural: "Drinkware", icon: CupSoda },
	[GearKind.Eyewear]: { label: "Eyewear", plural: "Eyewear", icon: Glasses },
	[GearKind.Travel]: { label: "Travel", plural: "Travel", icon: Luggage },
	[GearKind.Outdoor]: { label: "Outdoor", plural: "Outdoor", icon: Umbrella },
	[GearKind.Other]: { label: "Other", plural: "Other", icon: Package },
};
