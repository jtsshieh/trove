import { Backpack, CupSoda, Droplets, Glasses, HardHat, Luggage, Mountain, Package, PenLine, Snowflake, Umbrella, type LucideIcon } from "lucide-react";

import { GearKind } from "@/generated/prisma/enums";

/** Each kind's name, heading and the icon that stands in for a missing photo. */
export const KIND_META: Record<GearKind, { label: string; plural: string; icon: LucideIcon }> = {
	[GearKind.Drinkware]: { label: "Drinkware", plural: "Drinkware", icon: CupSoda },
	[GearKind.Eyewear]: { label: "Eyewear", plural: "Eyewear", icon: Glasses },
	[GearKind.Carry]: { label: "Everyday carry", plural: "Everyday carry", icon: PenLine },
	[GearKind.Travel]: { label: "Travel", plural: "Travel accessories", icon: Luggage },
	[GearKind.Outdoor]: { label: "Outdoor", plural: "Outdoor", icon: Umbrella },
	[GearKind.Snowboard]: { label: "Snowboard setup", plural: "Board setup", icon: Mountain },
	[GearKind.SnowProtection]: { label: "Snow protection", plural: "Helmet & goggles", icon: HardHat },
	[GearKind.Consumable]: { label: "Care product", plural: "Waterproofing & care", icon: Droplets },
	[GearKind.Other]: { label: "Other", plural: "Other", icon: Package },
};

/**
 * Gear's tabs, each a set of kinds shown as its own sections. Everyday things
 * share a tab; a sport with a full kit gets its own; what you use up caring for
 * gear sits apart from the gear itself. Luggage and packing have their own tabs.
 */
export const GEAR_TABS = [
	{
		slug: "",
		name: "Everyday",
		icon: Backpack,
		kinds: [GearKind.Drinkware, GearKind.Eyewear, GearKind.Carry, GearKind.Outdoor, GearKind.Travel, GearKind.Other],
	},
	{ slug: "snow", name: "Snow", icon: Snowflake, kinds: [GearKind.Snowboard, GearKind.SnowProtection] },
	{ slug: "care", name: "Care", icon: Droplets, kinds: [GearKind.Consumable] },
] as const satisfies readonly { slug: string; name: string; icon: LucideIcon; kinds: readonly GearKind[] }[];

export type GearTab = (typeof GEAR_TABS)[number];
export type GearTabSlug = GearTab["slug"];

export const gearTab = (slug: GearTabSlug): GearTab => GEAR_TABS.find((t) => t.slug === slug) ?? GEAR_TABS[0];
