import type { Order, OrderApp, OrderLine } from "../_data/api";

/** How a report's period is picked: a calendar month, quarter or year you step through, everything, or your own dates. */
export type Grain = "month" | "quarter" | "year" | "all" | "custom";

export interface Period {
	/** First day, inclusive (UTC midnight). */
	from: Date;
	/** Day after the last, exclusive. */
	to: Date;
	label: string;
}

const DAY = 86_400_000;
const utc = (y: number, m: number, d = 1) => new Date(Date.UTC(y, m, d));
const monthName = (d: Date, month: "long" | "short" = "long") => d.toLocaleDateString("en-US", { month, year: "numeric", timeZone: "UTC" });

/** The period a grain covers around an anchor day. */
export function periodOf(grain: Exclude<Grain, "all" | "custom">, anchor: Date): Period {
	const y = anchor.getUTCFullYear();
	const m = anchor.getUTCMonth();
	if (grain === "month") return { from: utc(y, m), to: utc(y, m + 1), label: monthName(anchor) };
	if (grain === "quarter") {
		const q = Math.floor(m / 3);
		return { from: utc(y, q * 3), to: utc(y, q * 3 + 3), label: `Q${q + 1} ${y}` };
	}
	return { from: utc(y, 0), to: utc(y + 1, 0), label: String(y) };
}

/** The anchor one period earlier (-1) or later (+1). */
export function stepAnchor(grain: Exclude<Grain, "all" | "custom">, anchor: Date, dir: -1 | 1): Date {
	const y = anchor.getUTCFullYear();
	const m = anchor.getUTCMonth();
	if (grain === "month") return utc(y, m + dir);
	if (grain === "quarter") return utc(y, m + 3 * dir);
	return utc(y + dir, 0);
}

/** A line's day: its own, else its order's. */
export const lineDate = (line: OrderLine, order: Order) => line.orderedAt ?? order.date;

export interface DatedLine {
	line: OrderLine;
	order: Order;
	date: Date;
}

/** Every dated line, oldest first. */
export function datedLines(orders: readonly Order[]): DatedLine[] {
	const out: DatedLine[] = [];
	for (const order of orders) {
		for (const line of order.lines) {
			const date = lineDate(line, order);
			if (date) out.push({ line, order, date });
		}
	}
	return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** The whole span of the lines, for All time. */
export function allTime(lines: readonly DatedLine[]): Period {
	if (lines.length === 0) {
		const now = new Date();
		return { from: utc(now.getUTCFullYear(), 0), to: utc(now.getUTCFullYear() + 1, 0), label: "All time" };
	}
	const first = lines[0].date;
	const last = lines[lines.length - 1].date;
	return { from: utc(first.getUTCFullYear(), first.getUTCMonth()), to: utc(last.getUTCFullYear(), last.getUTCMonth() + 1), label: "All time" };
}

export type BucketUnit = "day" | "week" | "month" | "year";

export interface Bucket {
	from: Date;
	to: Date;
	label: string;
	/** A short label for the axis, or null where the axis skips it. */
	tick: string | null;
	cents: number;
	orders: Set<string>;
}

/** Bars fine enough to show a pattern, few enough to read: days for a month, weeks for a quarter, months for a year. */
export function bucketUnit(period: Period): BucketUnit {
	const days = (period.to.getTime() - period.from.getTime()) / DAY;
	if (days <= 62) return "day";
	if (days <= 200) return "week";
	if (days <= 3 * 366) return "month";
	return "year";
}

/** Empty buckets spanning the period. */
export function buckets(period: Period, unit: BucketUnit): Bucket[] {
	const out: Bucket[] = [];
	let at = period.from;
	while (at < period.to) {
		const y = at.getUTCFullYear();
		const m = at.getUTCMonth();
		const d = at.getUTCDate();
		let next: Date;
		let label: string;
		let tick: string | null;
		if (unit === "day") {
			next = utc(y, m, d + 1);
			label = at.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
			tick = d === 1 || d % 7 === 1 ? at.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : null;
		} else if (unit === "week") {
			next = utc(y, m, d + 7);
			const end = new Date(Math.min(next.getTime(), period.to.getTime()) - DAY);
			label = `${at.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })} – ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`;
			tick = out.length % 2 === 0 ? at.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : null;
		} else if (unit === "month") {
			next = utc(y, m + 1);
			label = monthName(at);
			tick = at.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
		} else {
			next = utc(y + 1, 0);
			label = String(y);
			tick = String(y);
		}
		out.push({ from: at, to: next > period.to ? period.to : next, label, tick, cents: 0, orders: new Set() });
		at = next;
	}
	// Months across years: say the year where it changes.
	if (unit === "month" && out.length > 12) {
		out.forEach((b, i) => (b.tick = b.from.getUTCMonth() === 0 || i === 0 ? String(b.from.getUTCFullYear()) : null));
	}
	return out;
}

export interface Share {
	key: string;
	label: string;
	cents: number;
	orders: number;
	units: number;
}

export interface ItemSpend {
	key: string;
	line: OrderLine;
	cents: number;
	units: number;
}

export interface Report {
	currency: string;
	/** Spending in other currencies, never added in. */
	otherCurrencies: Map<string, number>;
	cents: number;
	saved: number;
	orders: number;
	units: number;
	unpriced: number;
	unit: BucketUnit;
	buckets: Bucket[];
	retailers: Share[];
	apps: Share[];
	items: ItemSpend[];
	/** Every line in the period, oldest first, in any currency: the ledger. */
	entries: DatedLine[];
}

/** What was bought in a period: totals, a spending series and the breakdowns, in the period's main currency. */
export function buildReport(lines: readonly DatedLine[], period: Period, appName: (app: OrderApp) => string): Report {
	const inside = lines.filter((l) => l.date >= period.from && l.date < period.to);
	const byCurrency = new Map<string, number>();
	for (const { line } of inside)
		if (line.unitPriceCents != null) byCurrency.set(line.currency, (byCurrency.get(line.currency) ?? 0) + line.unitPriceCents * line.quantity);
	const currency = [...byCurrency].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "USD";
	const otherCurrencies = new Map([...byCurrency].filter(([c]) => c !== currency));

	const unit = bucketUnit(period);
	const bars = buckets(period, unit);
	const retailers = new Map<string, Share & { keys: Set<string> }>();
	const apps = new Map<string, Share & { keys: Set<string> }>();
	const items = new Map<string, ItemSpend>();
	const orders = new Set<string>();
	let cents = 0;
	let saved = 0;
	let units = 0;
	let unpriced = 0;
	const share = (map: Map<string, Share & { keys: Set<string> }>, key: string, label: string) => {
		let s = map.get(key);
		if (!s) map.set(key, (s = { key, label, cents: 0, orders: 0, units: 0, keys: new Set() }));
		return s;
	};

	for (const { line, order, date } of inside) {
		if (line.currency !== currency) continue;
		orders.add(order.key);
		units += line.quantity;
		const r = share(retailers, line.retailer, line.retailer);
		const a = share(apps, line.app, appName(line.app));
		r.keys.add(order.key);
		a.keys.add(order.key);
		r.units += line.quantity;
		a.units += line.quantity;
		if (line.unitPriceCents == null) {
			unpriced++;
			continue;
		}
		const paid = line.unitPriceCents * line.quantity;
		cents += paid;
		r.cents += paid;
		a.cents += paid;
		if (line.listPriceCents != null && line.listPriceCents > line.unitPriceCents) saved += (line.listPriceCents - line.unitPriceCents) * line.quantity;
		const bar = bars.find((b) => date >= b.from && date < b.to);
		if (bar) {
			bar.cents += paid;
			bar.orders.add(order.key);
		}
		const key = `${line.app}:${line.item.id}:${line.currency}`;
		const item = items.get(key) ?? { key, line, cents: 0, units: 0 };
		item.cents += paid;
		item.units += line.quantity * Math.max(1, line.packSize);
		items.set(key, item);
	}

	const ranked = (map: Map<string, Share & { keys: Set<string> }>) =>
		[...map.values()].map(({ keys, ...s }) => ({ ...s, orders: keys.size })).sort((x, y) => y.cents - x.cents || y.units - x.units);
	return {
		currency,
		otherCurrencies,
		cents,
		saved,
		orders: orders.size,
		units,
		unpriced,
		unit,
		buckets: bars,
		retailers: ranked(retailers),
		apps: ranked(apps),
		items: [...items.values()].sort((x, y) => y.cents - x.cents),
		entries: inside,
	};
}
