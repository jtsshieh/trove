import type { FilterState } from "@/components/filter-menu";

import { allTime, periodOf, type DatedLine, type Grain, type Period } from "./report-model";

/** A report as the URL holds it: the in-app Report and its printable page read the same one. */
export interface ReportParams {
	grain: Grain;
	/** A day inside the month, quarter or year shown. */
	anchor: Date;
	/** Your own dates, as YYYY-MM-DD, both inclusive. */
	from: string;
	to: string;
	filters: FilterState;
}

const GRAINS: Grain[] = ["month", "quarter", "year", "all", "custom"];
const FILTER_KEYS = ["retailer", "app"] as const;

/** Today, as a UTC day. */
export function today(): Date {
	const now = new Date();
	return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}
export const dayInput = (d: Date) => d.toISOString().slice(0, 10);
const fromInput = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00.000Z`) : null);

export function readParams(sp: URLSearchParams): ReportParams {
	const t = today();
	const grain = (GRAINS as string[]).includes(sp.get("period") ?? "") ? (sp.get("period") as Grain) : "year";
	const filters: FilterState = {};
	for (const key of FILTER_KEYS) {
		const values = sp.getAll(key).filter(Boolean);
		if (values.length) filters[key] = values;
	}
	return {
		grain,
		anchor: fromInput(sp.get("at")) ?? t,
		from: fromInput(sp.get("from")) ? sp.get("from")! : dayInput(new Date(Date.UTC(t.getUTCFullYear(), 0, 1))),
		to: fromInput(sp.get("to")) ? sp.get("to")! : dayInput(t),
		filters,
	};
}

/** Only what differs from the defaults, so a plain Report link stays plain. */
export function writeParams(p: ReportParams): URLSearchParams {
	const sp = new URLSearchParams();
	if (p.grain !== "year") sp.set("period", p.grain);
	if ((p.grain === "month" || p.grain === "quarter" || p.grain === "year") && dayInput(p.anchor) !== dayInput(today())) sp.set("at", dayInput(p.anchor));
	if (p.grain === "custom") {
		sp.set("from", p.from);
		sp.set("to", p.to);
	}
	for (const key of FILTER_KEYS) for (const v of p.filters[key] ?? []) sp.append(key, v);
	return sp;
}

const fmtDay = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** The period the params pick; All time spans the lines given. */
export function resolvePeriod(p: ReportParams, lines: readonly DatedLine[]): Period {
	if (p.grain === "all") return allTime(lines);
	if (p.grain === "custom") {
		const from = fromInput(p.from) ?? today();
		const to = fromInput(p.to) ?? today();
		const [a, b] = from <= to ? [from, to] : [to, from];
		return { from: a, to: new Date(b.getTime() + 86_400_000), label: `${fmtDay(a)} – ${fmtDay(b)}` };
	}
	return periodOf(p.grain, p.anchor);
}
