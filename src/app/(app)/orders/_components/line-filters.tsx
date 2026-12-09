import { LayoutGrid, Store } from "lucide-react";

import type { FilterDimension } from "@/components/filter-menu";
import { getApp } from "@/lib/apps";

import type { OrderApp } from "../_data/api";

export const APP_ORDER: OrderApp[] = ["closet", "electronics", "gear", "home", "bathroom"];

/** Retailer and App filters over anything that has both, each option counted. */
export function lineDimensions<T>(things: readonly T[], retailersOf: (t: T) => string[], appsOf: (t: T) => OrderApp[]): FilterDimension[] {
	const retailers = new Map<string, number>();
	const apps = new Map<OrderApp, number>();
	for (const t of things) {
		for (const r of new Set(retailersOf(t))) retailers.set(r, (retailers.get(r) ?? 0) + 1);
		for (const a of new Set(appsOf(t))) apps.set(a, (apps.get(a) ?? 0) + 1);
	}
	return [
		{
			key: "retailer",
			label: "Retailer",
			icon: <Store />,
			options: [...retailers].sort(([a], [b]) => a.localeCompare(b)).map(([value, count]) => ({ value, label: value, count })),
		},
		{
			key: "app",
			label: "App",
			icon: <LayoutGrid />,
			options: APP_ORDER.filter((a) => apps.has(a)).map((value) => ({ value, label: getApp(value)!.name, count: apps.get(value) })),
		},
	];
}
