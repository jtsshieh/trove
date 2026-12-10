import type { Route } from "next";

import { ELECTRONICS_TABS } from "@/app/(app)/electronics/kinds";
import { GEAR_TABS } from "@/app/(app)/gear/kinds";
import { tabHref, tabOfKind } from "@/app/(app)/home/kinds";
import type { ElectronicKind, FurnitureKind, GearKind } from "@/generated/prisma/enums";
import { linkedItemHref } from "@/lib/use-linked-item";

/** The Electronics tab an item of this kind is listed on. */
export function electronicsHref(kind: ElectronicKind): Route {
	const slug = ELECTRONICS_TABS.find((t) => (t.kinds as readonly ElectronicKind[]).includes(kind))?.slug;
	return (slug ? `/electronics/${slug}` : "/electronics") as Route;
}

/** The Gear tab an item of this kind is listed on. */
export function gearHref(kind: GearKind): Route {
	const slug = GEAR_TABS.find((t) => (t.kinds as readonly GearKind[]).includes(kind))?.slug;
	return (slug ? `/gear/${slug}` : "/gear") as Route;
}

/** An item's record, as the board and orders carry it: whichever app it belongs to. */
export interface AppRecord {
	clothing?: { id: string } | null;
	electronic?: { id: string; kind: ElectronicKind } | null;
	gear?: { id: string; kind: GearKind } | null;
	furniture?: { id: string; kind: FurnitureKind } | null;
	luggage?: { id: string } | null;
	container?: { id: string } | null;
	document?: { id: string } | null;
	bathroomProduct?: { id: string } | null;
}

/**
 * The item in its own app, opened on it (`?item=`): the tab its kind is listed
 * on, its editor open and its card ringed. Documents open on their list.
 */
export function appItemHref(record: AppRecord): { href: Route; app: string } | null {
	if (record.clothing) return { href: linkedItemHref("/closet/clothing", record.clothing.id), app: "Clothing" };
	if (record.electronic) return { href: linkedItemHref(electronicsHref(record.electronic.kind), record.electronic.id), app: "Electronics" };
	if (record.gear) return { href: linkedItemHref(gearHref(record.gear.kind), record.gear.id), app: "Gear" };
	if (record.furniture) return { href: linkedItemHref(tabHref(tabOfKind(record.furniture.kind).slug), record.furniture.id), app: "Home" };
	if (record.luggage) return { href: linkedItemHref("/gear/luggage", record.luggage.id), app: "Luggage" };
	if (record.container) return { href: linkedItemHref("/gear/containers", record.container.id), app: "Containers" };
	if (record.document) return { href: "/documents" as Route, app: "Documents" };
	if (record.bathroomProduct) return { href: linkedItemHref("/bathroom", record.bathroomProduct.id), app: "Bathroom" };
	return null;
}
