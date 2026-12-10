import type { Route } from "next";

import { tabHref, tabOfKind } from "@/app/(app)/home/kinds";
import type { TileContent } from "@/components/tile";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { clothingTileContent } from "@/lib/clothing-tile";
import { getApp, type AppDef } from "@/lib/apps";
import { electronicTileContent } from "@/lib/electronic-tile";
import { furnitureTileContent } from "@/lib/furniture-tile";
import { gearTileContent } from "@/lib/gear-tile";
import { containerTileContent } from "@/lib/packing-gear-tile";
import { electronicsHref, gearHref } from "@/lib/item-href";
import { variantLabel } from "@/lib/generate-bathroom-name";
import type { VolumeUnitKey } from "@/lib/units";
import { linkedItemHref } from "@/lib/use-linked-item";

import type { AppItem, OrderApp, OrderLine } from "../_data/api";

/** The app an order line's item is in, for its chip and name: containers are Gear's, under their own name. */
export function orderAppDef(app: OrderApp): AppDef {
	if (app === "containers") return { ...getApp("gear")!, name: "Containers" };
	return getApp(app)!;
}

/** An order line's item as its own app's tile; a bathroom line shows the size that was bought. */
export function lineTile(line: AppItem, unit: VolumeUnitKey): TileContent {
	switch (line.app) {
		case "closet":
			return clothingTileContent(line.item);
		case "electronics":
			return electronicTileContent(line.item);
		case "gear":
			return gearTileContent(line.item);
		case "containers":
			return containerTileContent(line.item);
		case "home":
			return furnitureTileContent(line.item);
		case "bathroom": {
			const { product, ...variant } = line.item;
			const tile = bathroomTileContent({ ...product, variants: [variant] }, unit);
			return { ...tile, imageKey: variant.imageKey ?? tile.imageKey };
		}
	}
}

/** The size or variant a bathroom line bought ("Refill pouch · 1 L"), else null. */
export function lineVariant(line: OrderLine, unit: VolumeUnitKey): string | null {
	if (line.app !== "bathroom") return null;
	return variantLabel(line.item, line.item.product.sizeUnit ?? unit);
}

/** The item itself in its own app: the tab its kind is listed on, opened on it (`?item=`). */
export function itemHref(line: AppItem): Route {
	switch (line.app) {
		case "closet":
			return linkedItemHref("/closet/clothing", line.item.id);
		case "electronics":
			return linkedItemHref(electronicsHref(line.item.kind), line.item.id);
		case "gear":
			return linkedItemHref(gearHref(line.item.kind), line.item.id);
		case "containers":
			return linkedItemHref("/gear/containers", line.item.id);
		case "home":
			return linkedItemHref(tabHref(tabOfKind(line.item.kind).slug), line.item.id);
		case "bathroom":
			return linkedItemHref("/bathroom", line.item.product.id);
	}
}

const formatters = new Map<string, Intl.NumberFormat>();

/** "$1,234.50", in the line's own currency. */
export function money(cents: number, currency: string): string {
	let f = formatters.get(currency);
	if (!f) formatters.set(currency, (f = new Intl.NumberFormat("en-US", { style: "currency", currency })));
	return f.format(cents / 100);
}

/** Amounts in more than one currency are listed side by side, never added together. */
export type Amounts = Map<string, number>;

export const addTo = (amounts: Amounts, currency: string, cents: number) => amounts.set(currency, (amounts.get(currency) ?? 0) + cents);

/** "$120.00" or "$120.00 + €40.00". */
export function formatAmounts(amounts: Amounts): string {
	return [...amounts]
		.sort(([a], [b]) => (a === "USD" ? -1 : b === "USD" ? 1 : a.localeCompare(b)))
		.map(([currency, cents]) => money(cents, currency))
		.join(" + ");
}

/** What an order came to: paid and saved per currency, its units, and how many lines have no price. */
export function orderTotals(lines: readonly OrderLine[]) {
	const paid: Amounts = new Map();
	const saved: Amounts = new Map();
	let units = 0;
	let unpriced = 0;
	for (const l of lines) {
		units += l.quantity;
		if (l.unitPriceCents == null) {
			unpriced++;
			continue;
		}
		addTo(paid, l.currency, l.unitPriceCents * l.quantity);
		if (l.listPriceCents != null && l.listPriceCents > l.unitPriceCents) addTo(saved, l.currency, (l.listPriceCents - l.unitPriceCents) * l.quantity);
	}
	return { paid, saved, units, unpriced };
}

/** "Nov 28, 2026": the day as saved (see orderDay), the same on the server and in every browser. */
export const formatDay = (date: Date, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) =>
	date.toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
