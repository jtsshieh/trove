import type { Place } from "@/generated/prisma/client";
import type { PlacePath } from "@/lib/place-paths";

import type { BathroomProductWithVariants, BathroomVariantWithStock, SupplyHomeRef } from "@/app/(app)/bathroom/_data/api";

import { restockOf } from "../board-model";

/** Out: none left. Last one: only what's in use (or a single spare). Stocked: a spare to go to. */
export type StockStatus = "out" | "last" | "stocked";

export const STATUS_ORDER: StockStatus[] = ["out", "last", "stocked"];

/** One supply as one location has it: every size and its refills, counted together. */
export interface StockEntry {
	product: BathroomProductWithVariants;
	/** The size it's bought in (the one with stock, else the last one it had). */
	bottle: BathroomVariantWithStock;
	/** Its home in this location, when one is set. */
	home: SupplyHomeRef | null;
	/** The room it's listed under: its home, else where most of it is. */
	roomId: string;
	/** Where its spares wait when that's not its room ("Toiletry Stock"), from the home's setup. */
	stockId: string | null;
	inUse: number;
	spare: number;
	refills: number;
	/** Away on a trip: not at hand, so not counted toward its status. */
	away: number;
	status: StockStatus;
}

export interface StockRoom {
	id: string;
	entries: StockEntry[];
}

export interface LocationStock {
	location: PlacePath;
	rooms: StockRoom[];
	counts: Record<StockStatus, number>;
}

export function statusOf(inUse: number, spare: number, refills: number): StockStatus {
	const backup = spare + refills;
	if (inUse + backup === 0) return "out";
	if (backup === 0 || inUse + backup === 1) return "last";
	return "stocked";
}

/**
 * What one top-level place (Home, the Dorm) holds of each supply, grouped by the
 * room each is used in. A supply is here when it has a home here, or units here,
 * or (without homes anywhere) ran out here.
 */
export function locationStock(
	products: BathroomProductWithVariants[],
	location: PlacePath,
	paths: PlacePath[],
	places: readonly Pick<Place, "id" | "parentId" | "restockFromId">[] | undefined,
): LocationStock {
	const scope = new Set(paths.filter((p) => p.topId === location.id).map((p) => p.id));
	const order = new Map(paths.map((p, i) => [p.id, i]));
	const entries: StockEntry[] = [];

	for (const product of products) {
		const home = product.homes.find((h) => scope.has(h.placeId)) ?? null;
		const sizes = product.variants.filter((v) => !v.isRefill);
		const here = (v: BathroomVariantWithStock) => Object.entries(v.stock.byPlace).filter(([id]) => scope.has(id));
		const held = product.variants.some((v) => here(v).some(([, s]) => s.onHand > 0));
		const ranOut = !product.homes.length && sizes.some((v) => v.stock.ranOutAt.some((id) => scope.has(id)));
		if (!home && !held && !ranOut) continue;

		let inUse = 0;
		let spare = 0;
		let refills = 0;
		let away = 0;
		const byPlace = new Map<string, number>();
		for (const v of product.variants)
			for (const [id, s] of here(v)) {
				if (v.isRefill) refills += s.inStock;
				else {
					inUse += s.open;
					spare += s.inStock;
				}
				away += s.inUse;
				byPlace.set(id, (byPlace.get(id) ?? 0) + s.onHand);
			}

		const bottle =
			sizes.find((v) => here(v).some(([, s]) => s.onHand > 0)) ??
			sizes.find((v) => v.stock.ranOutAt.some((id) => scope.has(id))) ??
			sizes[0] ??
			product.variants[0];
		if (!bottle) continue;
		const most = [...byPlace].sort((a, b) => b[1] - a[1])[0]?.[0];
		const roomId = home?.placeId ?? most ?? bottle.stock.ranOutAt.find((id) => scope.has(id)) ?? location.id;
		const stock = home ? (home.stockPlaceId ?? restockOf(home.placeId, places)) : null;
		entries.push({
			product,
			bottle,
			home,
			roomId,
			stockId: stock && stock !== roomId ? stock : null,
			inUse,
			spare,
			refills,
			away,
			status: statusOf(inUse, spare, refills),
		});
	}

	const byRoom = new Map<string, StockEntry[]>();
	for (const e of entries) byRoom.set(e.roomId, [...(byRoom.get(e.roomId) ?? []), e]);
	const rank = (e: StockEntry) => STATUS_ORDER.indexOf(e.status);
	const title = (e: StockEntry) => e.product.line || e.product.name;
	const rooms = [...byRoom]
		.sort((a, b) => (order.get(a[0]) ?? 0) - (order.get(b[0]) ?? 0))
		.map(([id, list]) => ({ id, entries: list.sort((a, b) => rank(a) - rank(b) || title(a).localeCompare(title(b))) }));
	const counts = { out: 0, last: 0, stocked: 0 };
	for (const e of entries) counts[e.status]++;
	return { location, rooms, counts };
}
