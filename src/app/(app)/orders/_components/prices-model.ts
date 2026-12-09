import type { AppItem, Order, OrderLine } from "../_data/api";

/** One purchase of an item, at the price paid for one of it. */
export interface PricePoint {
	date: Date;
	/** Paid for one: a multipack's price is split across its pieces. */
	cents: number;
	/** What one was listed at before any discount, when the receipt says. */
	listCents: number | null;
	retailer: string;
	quantity: number;
	orderKey: string;
}

/** Everything bought of one item (one size, for Bathroom), oldest first. */
export interface PriceHistory {
	key: string;
	line: AppItem & Pick<OrderLine, "packSize">;
	currency: string;
	points: PricePoint[];
	latest: PricePoint;
	low: number;
	high: number;
	/** How far the latest price sits from the first one, in percent. */
	change: number;
	/** Pieces bought across every purchase. */
	bought: number;
}

/** One item across orders: a Bathroom line is one size of a product, so sizes keep their own history. */
const itemKey = (l: OrderLine) => `${l.app}:${l.item.id}:${l.currency}`;

/** Every priced, dated purchase in the orders, grouped by item. */
export function priceHistories(orders: readonly Order[]): PriceHistory[] {
	const groups = new Map<string, { line: OrderLine; points: PricePoint[] }>();
	for (const order of orders) {
		for (const l of order.lines) {
			const date = l.orderedAt ?? order.date;
			// Unpriced, undated, or free in the box with something else: not a price paid.
			if (!l.unitPriceCents || !date) continue;
			const pack = Math.max(1, l.packSize);
			const key = itemKey(l);
			const group = groups.get(key) ?? groups.set(key, { line: l, points: [] }).get(key)!;
			group.points.push({
				date,
				cents: Math.round(l.unitPriceCents / pack),
				listCents: l.listPriceCents == null ? null : Math.round(l.listPriceCents / pack),
				retailer: l.retailer,
				quantity: l.quantity * pack,
				orderKey: order.key,
			});
		}
	}
	return [...groups].map(([key, { line, points }]) => {
		points.sort((a, b) => a.date.getTime() - b.date.getTime());
		const prices = points.map((p) => p.cents);
		const first = points[0];
		const latest = points[points.length - 1];
		return {
			key,
			line,
			currency: line.currency,
			points,
			latest,
			low: Math.min(...prices),
			high: Math.max(...prices),
			change: first.cents ? Math.round(((latest.cents - first.cents) / first.cents) * 100) : 0,
			bought: points.reduce((n, p) => n + p.quantity, 0),
		};
	});
}

/** Retailers by how often this item came from them: the order their colors are given in. */
export function retailersOf(history: PriceHistory): string[] {
	const counts = new Map<string, number>();
	for (const p of history.points) counts.set(p.retailer, (counts.get(p.retailer) ?? 0) + 1);
	return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([r]) => r);
}

/** Round numbers for a price axis from zero: 3 to 5 ticks, the top one at or above `max`. */
export function priceTicks(max: number): number[] {
	if (max <= 0) return [0, 100];
	const raw = max / 4;
	const mag = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
	const ticks: number[] = [];
	for (let t = 0; t < max + step; t += step) ticks.push(t);
	return ticks;
}
