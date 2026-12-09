"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";

import { orderHref } from "@/lib/orders";

import { formatDay, money } from "./lines";
import { priceTicks, retailersOf, type PriceHistory, type PricePoint } from "./prices-model";

/**
 * Retailer colors: the first three slots of the validated categorical palette
 * (they pass all-pairs in both modes), then gray for the rest. Light and dark are
 * each their own steps. A retailer keeps its slot by how often it sold this item,
 * so a filter never repaints it.
 */
export const PALETTE_CSS = `
.price-viz { --s1:#257de0; --s2:#f47230; --s3:#00b894; --s-other:#8a8a8a; --viz-line: oklch(0.72 0 0); --viz-grid: oklch(0.92 0 0); --viz-surface: var(--card); }
.dark .price-viz { --s1:#338ced; --s2:#e76624; --s3:#00a888; --s-other:#7a7a7a; --viz-line: oklch(0.5 0 0); --viz-grid: oklch(0.3 0 0); }
`;
const SLOTS = ["var(--s1)", "var(--s2)", "var(--s3)"];

export function retailerColors(history: PriceHistory): Map<string, string> {
	return new Map(retailersOf(history).map((r, i) => [r, SLOTS[i] ?? "var(--s-other)"]));
}

const H = 220;
const PAD = { top: 12, right: 16, bottom: 26, left: 52 };

/**
 * What one of an item cost each time it was bought: a dot per purchase, colored by
 * retailer, joined by a thin line in time order. One axis, in money from zero, so a
 * change reads at its true size. Hovering a dot names the purchase; clicking opens
 * its order.
 */
export function PriceChart({ history }: { history: PriceHistory }) {
	const box = useRef<HTMLDivElement>(null);
	const [width, setWidth] = useState(560);
	const [hover, setHover] = useState<number | null>(null);
	useLayoutEffect(() => {
		const el = box.current;
		if (!el) return;
		const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
		ro.observe(el);
		return () => ro.disconnect();
	}, []);

	const { points, currency } = history;
	const colors = retailerColors(history);
	const ticks = priceTicks(history.high);
	const top = ticks[ticks.length - 1];
	const t0 = points[0].date.getTime();
	const t1 = points[points.length - 1].date.getTime();
	// One purchase, or all on a day: give the time axis a little room either side.
	const span = t1 - t0 || 30 * 86_400_000;
	const lo = t1 === t0 ? t0 - span / 2 : t0;
	const plotW = width - PAD.left - PAD.right;
	const plotH = H - PAD.top - PAD.bottom;
	const x = (d: Date) => PAD.left + ((d.getTime() - lo) / span) * plotW;
	const y = (c: number) => PAD.top + plotH - (c / top) * plotH;
	const years = yearTicks(lo, lo + span);
	const hovered = hover == null ? null : points[hover];

	return (
		<div ref={box} className="price-viz relative w-full" data-testid="price-chart">
			<style>{PALETTE_CSS}</style>
			<svg width={width} height={H} role="img" aria-label={`Price paid over time, from ${money(history.low, currency)} to ${money(history.high, currency)}`}>
				{ticks.map((t) => (
					<g key={t}>
						<line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
						<text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
							{money(t, currency).replace(/\.00$/, "")}
						</text>
					</g>
				))}
				{years.map((yr) => (
					<text key={yr.label} x={x(yr.date)} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[11px] tabular-nums">
						{yr.label}
					</text>
				))}
				{points.length > 1 && (
					<polyline
						points={points.map((p) => `${x(p.date)},${y(p.cents)}`).join(" ")}
						fill="none"
						stroke="var(--viz-line)"
						strokeWidth={2}
						strokeLinejoin="round"
						strokeLinecap="round"
					/>
				)}
				{points.map((p, i) => (
					<g key={i}>
						<circle cx={x(p.date)} cy={y(p.cents)} r={hover === i ? 6 : 5} fill={colors.get(p.retailer)} stroke="var(--viz-surface)" strokeWidth={2} />
						{/* A hit target larger than the dot. */}
						<circle
							cx={x(p.date)}
							cy={y(p.cents)}
							r={14}
							fill="transparent"
							onPointerEnter={() => setHover(i)}
							onPointerLeave={() => setHover((h) => (h === i ? null : h))}
						/>
					</g>
				))}
			</svg>
			{hovered && (
				<Tooltip point={hovered} currency={currency} color={colors.get(hovered.retailer)!} left={x(hovered.date)} top={y(hovered.cents)} width={width} />
			)}
		</div>
	);
}

/** Jan 1 of each year inside the span, or the start and end months when it's under a year. */
function yearTicks(from: number, to: number): { date: Date; label: string }[] {
	const a = new Date(from);
	const b = new Date(to);
	const out: { date: Date; label: string }[] = [];
	for (let yr = a.getUTCFullYear() + 1; yr <= b.getUTCFullYear(); yr++) out.push({ date: new Date(Date.UTC(yr, 0, 1)), label: String(yr) });
	if (out.length) return out;
	const fmt = (d: Date) => formatDay(d, { month: "short", year: "numeric" });
	return fmt(a) === fmt(b)
		? [{ date: new Date((from + to) / 2), label: fmt(a) }]
		: [
				{ date: a, label: fmt(a) },
				{ date: b, label: fmt(b) },
			];
}

function Tooltip({
	point,
	currency,
	color,
	left,
	top,
	width,
}: {
	point: PricePoint;
	currency: string;
	color: string;
	left: number;
	top: number;
	width: number;
}) {
	const flip = left > width - 180;
	return (
		<div
			role="tooltip"
			className="bg-popover text-popover-foreground pointer-events-none absolute z-10 flex w-max max-w-56 flex-col gap-0.5 rounded-lg px-2.5 py-1.5 shadow-md ring-1 ring-black/5"
			style={{ left: flip ? undefined : left + 12, right: flip ? width - left + 12 : undefined, top: Math.max(0, top - 28) }}
		>
			<span className="text-label font-semibold tabular-nums">
				{money(point.cents, currency)}
				{point.listCents != null && point.listCents > point.cents && (
					<s className="text-muted-foreground ml-1.5 font-normal">{money(point.listCents, currency)}</s>
				)}
			</span>
			<span className="text-meta flex items-center gap-1.5">
				<span aria-hidden className="size-2 rounded-full" style={{ background: color }} />
				{point.retailer}
			</span>
			<span className="text-meta text-muted-foreground">
				{formatDay(point.date)}
				{point.quantity > 1 && ` · ${point.quantity} bought`}
			</span>
		</div>
	);
}

/** The retailers on this chart, each with its color: always shown when there's more than one. */
export function RetailerLegend({ history }: { history: PriceHistory }) {
	const colors = retailerColors(history);
	if (colors.size < 2) return null;
	return (
		<ul className="price-viz text-meta flex flex-wrap gap-x-3 gap-y-1" aria-label="Retailers">
			<style>{PALETTE_CSS}</style>
			{[...colors].map(([r, c]) => (
				<li key={r} className="flex items-center gap-1.5">
					<span aria-hidden className="size-2.5 rounded-full" style={{ background: c }} />
					{r}
				</li>
			))}
		</ul>
	);
}

/** The same purchases as a table, newest first, each linking to its order. */
export function PriceTable({ history }: { history: PriceHistory }) {
	const colors = retailerColors(history);
	return (
		<table className="price-viz text-body w-full" data-testid="price-table">
			<thead>
				<tr className="text-meta text-muted-foreground text-left">
					<th className="py-1.5 font-normal">Date</th>
					<th className="py-1.5 font-normal">Retailer</th>
					<th className="py-1.5 text-right font-normal">Bought</th>
					<th className="py-1.5 text-right font-normal">Each</th>
				</tr>
			</thead>
			<tbody>
				{[...history.points].reverse().map((p, i) => (
					<tr key={i} className="border-t">
						<td className="py-1.5 tabular-nums">
							<Link href={orderHref(p.orderKey)} className="rounded-sm outline-none hover:underline focus-visible:shadow-[var(--focus-ring)]">
								{formatDay(p.date)}
							</Link>
						</td>
						<td className="py-1.5">
							<span className="flex items-center gap-1.5">
								<span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: colors.get(p.retailer) }} />
								<span className="truncate">{p.retailer}</span>
							</span>
						</td>
						<td className="py-1.5 text-right tabular-nums">{p.quantity}</td>
						<td className="py-1.5 text-right tabular-nums">
							{money(p.cents, history.currency)}
							{p.listCents != null && p.listCents > p.cents && <s className="text-muted-foreground text-meta ml-1.5">{money(p.listCents, history.currency)}</s>}
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

/** A row's small trend: the same line, no axes, ending in a dot. */
export function Sparkline({ history, className }: { history: PriceHistory; className?: string }) {
	const { points } = history;
	const w = 88;
	const h = 28;
	const t0 = points[0].date.getTime();
	const span = points[points.length - 1].date.getTime() - t0 || 1;
	const top = Math.max(1, history.high);
	const px = (p: PricePoint) => (points.length === 1 ? w / 2 : 3 + ((p.date.getTime() - t0) / span) * (w - 6));
	const py = (p: PricePoint) => h - 3 - (p.cents / top) * (h - 6);
	const last = points[points.length - 1];
	return (
		<svg width={w} height={h} aria-hidden className={`price-viz ${className ?? ""}`}>
			<style>{PALETTE_CSS}</style>
			{points.length > 1 && (
				<polyline
					points={points.map((p) => `${px(p)},${py(p)}`).join(" ")}
					fill="none"
					stroke="var(--viz-line)"
					strokeWidth={1.5}
					strokeLinejoin="round"
					strokeLinecap="round"
				/>
			)}
			<circle cx={px(last)} cy={py(last)} r={3} fill="var(--s1)" />
		</svg>
	);
}
