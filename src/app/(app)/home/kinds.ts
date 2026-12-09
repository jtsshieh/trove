import {
	AirVent,
	Archive,
	Armchair,
	BedDouble,
	BedSingle,
	Blinds,
	CookingPot,
	Flower2,
	Frame,
	Hammer,
	Lamp,
	LampDesk,
	Layers,
	Microwave,
	Package,
	RectangleHorizontal,
	Sofa,
	SprayCan,
	Table2,
	Utensils,
	UtensilsCrossed,
	Wrench,
	type LucideIcon,
} from "lucide-react";
import type { Route } from "next";

import { FurnitureKind } from "@/generated/prisma/enums";

/** Each kind's name, heading and the icon that stands in for a missing photo. */
export const KIND_META: Record<FurnitureKind, { label: string; plural: string; icon: LucideIcon }> = {
	[FurnitureKind.Desk]: { label: "Desk", plural: "Desks", icon: LampDesk },
	[FurnitureKind.Seating]: { label: "Seating", plural: "Seating", icon: Armchair },
	[FurnitureKind.Table]: { label: "Table", plural: "Tables", icon: Table2 },
	[FurnitureKind.Storage]: { label: "Storage", plural: "Storage", icon: Archive },
	[FurnitureKind.Bed]: { label: "Bed", plural: "Beds", icon: BedDouble },
	[FurnitureKind.Lighting]: { label: "Lighting", plural: "Lighting", icon: Lamp },
	[FurnitureKind.Accessory]: { label: "Accessory", plural: "Accessories", icon: Layers },
	[FurnitureKind.Other]: { label: "Other", plural: "Other", icon: Package },
	[FurnitureKind.Cookware]: { label: "Cookware", plural: "Cookware", icon: CookingPot },
	[FurnitureKind.Utensil]: { label: "Utensil", plural: "Utensils", icon: Utensils },
	[FurnitureKind.Tableware]: { label: "Tableware", plural: "Tableware", icon: UtensilsCrossed },
	[FurnitureKind.KitchenAppliance]: { label: "Kitchen appliance", plural: "Kitchen appliances", icon: Microwave },
	[FurnitureKind.HomeAppliance]: { label: "Appliance", plural: "Appliances", icon: AirVent },
	[FurnitureKind.Bedding]: { label: "Bedding", plural: "Bedding", icon: BedSingle },
	[FurnitureKind.Curtain]: { label: "Curtain", plural: "Curtains & drapery", icon: Blinds },
	[FurnitureKind.Rug]: { label: "Rug", plural: "Rugs", icon: RectangleHorizontal },
	[FurnitureKind.Decor]: { label: "Decor", plural: "Decor", icon: Frame },
	[FurnitureKind.Tool]: { label: "Tool", plural: "Tools", icon: Hammer },
	[FurnitureKind.Cleaning]: { label: "Cleaning", plural: "Cleaning", icon: SprayCan },
};

/**
 * Home's tabs, each a set of kinds shown as its own sections. Accessories sit
 * with furniture, but most are parts of a piece and show inside it, whatever
 * tab the piece is on. Every kind is on exactly one tab.
 */
export const HOME_TABS = [
	{
		slug: "",
		name: "Furniture",
		icon: Sofa,
		kinds: [
			FurnitureKind.Desk,
			FurnitureKind.Seating,
			FurnitureKind.Table,
			FurnitureKind.Storage,
			FurnitureKind.Bed,
			FurnitureKind.Lighting,
			FurnitureKind.Accessory,
			FurnitureKind.Other,
		],
	},
	{
		slug: "kitchen",
		name: "Kitchen",
		icon: CookingPot,
		kinds: [FurnitureKind.Cookware, FurnitureKind.Utensil, FurnitureKind.Tableware, FurnitureKind.KitchenAppliance],
	},
	{ slug: "appliances", name: "Appliances", icon: AirVent, kinds: [FurnitureKind.HomeAppliance] },
	{
		slug: "decor",
		name: "Decor & linens",
		icon: Flower2,
		kinds: [FurnitureKind.Bedding, FurnitureKind.Curtain, FurnitureKind.Rug, FurnitureKind.Decor],
	},
	{ slug: "tools", name: "Tools & cleaning", icon: Wrench, kinds: [FurnitureKind.Tool, FurnitureKind.Cleaning] },
] as const satisfies readonly { slug: string; name: string; icon: LucideIcon; kinds: readonly FurnitureKind[] }[];

export type HomeTab = (typeof HOME_TABS)[number];
export type HomeTabSlug = HomeTab["slug"];

export const homeTab = (slug: HomeTabSlug): HomeTab => HOME_TABS.find((t) => t.slug === slug) ?? HOME_TABS[0];

/** The tab a kind lives on. */
export const tabOfKind = (kind: FurnitureKind): HomeTab => HOME_TABS.find((t) => (t.kinds as readonly FurnitureKind[]).includes(kind)) ?? HOME_TABS[0];

export const tabHref = (slug: HomeTabSlug) => (slug ? `/home/${slug}` : "/home") as Route;

/**
 * The tabs worth showing: Furniture always, any other tab with an item of its
 * own (parts show inside their piece, so they don't count), and the one being
 * looked at, so it doesn't vanish when its last item goes.
 */
export function visibleTabs(items: readonly { kind: FurnitureKind; forId: string | null; archivedAt: Date | string | null }[], current: HomeTabSlug | null) {
	const used = new Set(items.filter((i) => !i.forId && !i.archivedAt).map((i) => tabOfKind(i.kind).slug));
	return HOME_TABS.filter((t) => t.slug === "" || t.slug === current || used.has(t.slug));
}
