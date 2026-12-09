"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Printer, ReceiptText } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from "react";

import { HeaderActions } from "@/components/app-shell/header-slots";
import { FilterMenu, matchesFilters } from "@/components/filter-menu";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useVolumeUnit } from "@/components/volume-unit";
import { getApp } from "@/lib/apps";

import type { OrderApp } from "../_data/api";
import { ordersQueryOptions } from "../_data/queries";
import { lineDimensions } from "./line-filters";
import { formatAmounts, lineTile, money } from "./lines";
import { Thumb } from "./marks";
import { OrdersSkeleton } from "./orders-skeleton";
import { PALETTE_CSS } from "./price-chart";
import { priceTicks } from "./prices-model";
import { Ledger } from "./report-ledger";
import { buildReport, datedLines, periodOf, stepAnchor, type Bucket, type DatedLine, type Report, type Share } from "./report-model";
import { readParams, resolvePeriod, today, writeParams, type ReportParams } from "./report-params";

export function ReportContent() {
	return (
		<Suspense fallback={<OrdersSkeleton />}>
			<ReportData />
		</Suspense>
	);
}

function ReportData() {
	const { data: orders } = useSuspenseQuery(ordersQueryOptions);
	return <ReportView lines={useMemo(() => datedLines(orders), [orders])} />;
}

export const appName = (app: OrderApp) => getApp(app)?.name ?? app;

/** The lines a report's filters keep. */
export function filterLines(lines: readonly DatedLine[], params: ReportParams) {
	return lines.filter((l) => matchesFilters(l, params.filters, { retailer: (x) => x.line.retailer, app: (x) => x.line.app }));
}

/** The report's params, read from and written to the URL. */
function useReportParams() {
	const sp = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();
	const params = useMemo(() => readParams(new URLSearchParams(sp.toString())), [sp]);
	const set = (patch: Partial<ReportParams>) => {
		const q = writeParams({ ...params, ...patch }).toString();
		router.replace((q ? `${pathname}?${q}` : pathname) as Route, { scroll: false });
	};
	return [params, set] as const;
}

/**
 * What you spent over a stretch of time: a month, quarter or year you step
 * through, everything, or dates of your own. Totals lead, then spending across the
 * period, where it went, and what it went on.
 */
function ReportView({ lines }: { lines: DatedLine[] }) {
	const [params, setParams] = useReportParams();
	const { grain, anchor, filters } = params;

	const dimensions = useMemo(
		() =>
			lineDimensions(
				lines,
				(l) => [l.line.retailer],
				(l) => [l.line.app],
			),
		[lines],
	);
	const filtered = useMemo(() => filterLines(lines, params), [lines, params]);
	const period = useMemo(() => resolvePeriod(params, filtered), [params, filtered]);
	const report = useMemo(() => buildReport(filtered, period, appName), [filtered, period]);

	const stepping = grain === "month" || grain === "quarter" || grain === "year";
	const step = (dir: -1 | 1) => stepping && setParams({ anchor: stepAnchor(grain, anchor, dir) });
	const atEnd = stepping && periodOf(grain, stepAnchor(grain, anchor, 1)).from > today();
	const atStart = stepping && lines.length > 0 && period.from <= lines[0].date;

	if (lines.length === 0) {
		return (
			<EmptyState
				className="m-6"
				icon={<ReceiptText className="size-6" />}
				title="Nothing to report yet"
				description="Reports add up your orders once they have dates."
			/>
		);
	}

	return (
		<div className="price-viz flex flex-col gap-5 p-4 sm:p-6" data-testid="report">
			<style>{PALETTE_CSS}</style>
			<HeaderActions>
				{/* The report on a page of its own, all of it, ledger included, ready to print. */}
				<Button variant="outline" render={<a href={`/print/orders?${writeParams(params)}`} target="_blank" rel="noopener" />} nativeButton={false}>
					<Printer data-icon="inline-start" /> Print
				</Button>
			</HeaderActions>

			<div className="flex flex-col gap-3 print:hidden">
				<div className="flex flex-wrap items-center gap-2">
					<Segmented
						label="Period"
						value={grain}
						onValueChange={(g) => setParams({ grain: g })}
						options={[
							{ value: "month", label: "Month" },
							{ value: "quarter", label: "Quarter" },
							{ value: "year", label: "Year" },
							{ value: "all", label: "All time" },
							{ value: "custom", label: "Dates" },
						]}
					/>
					<FilterMenu dimensions={dimensions} value={filters} onValueChange={(f) => setParams({ filters: f })} />
				</div>
				{grain === "custom" && (
					<div className="flex flex-wrap items-center gap-2">
						<DateField label="From" value={params.from} onChange={(from) => setParams({ from })} />
						<span className="text-muted-foreground">–</span>
						<DateField label="To" value={params.to} onChange={(to) => setParams({ to })} />
					</div>
				)}
			</div>

			<div className="flex items-center gap-2">
				{stepping && (
					<Button variant="ghost" size="icon" aria-label="Earlier" disabled={atStart} onClick={() => step(-1)} className="print:hidden">
						<ChevronLeft />
					</Button>
				)}
				<h2 className="text-title font-semibold tabular-nums" data-testid="report-period">
					{period.label}
				</h2>
				{stepping && (
					<Button variant="ghost" size="icon" aria-label="Later" disabled={atEnd} onClick={() => step(1)} className="print:hidden">
						<ChevronRight />
					</Button>
				)}
				{stepping && anchor.getTime() !== today().getTime() && !atEnd && (
					<Button variant="ghost" size="sm" onClick={() => setParams({ anchor: today() })} className="ml-auto print:hidden">
						{grain === "month" ? "This month" : grain === "quarter" ? "This quarter" : "This year"}
					</Button>
				)}
			</div>

			{report.orders === 0 ? (
				<p className="text-body text-muted-foreground rounded-2xl border border-dashed py-10 text-center">Nothing bought in {period.label}.</p>
			) : (
				<ReportBody report={report} />
			)}
		</div>
	);
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
	return (
		<label className="flex items-center gap-2">
			<span className="text-meta text-muted-foreground">{label}</span>
			<input
				type="date"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				className="recessed focus-visible:recessed-focus text-body h-8 rounded-(--control-radius) px-2.5 tabular-nums outline-none"
			/>
		</label>
	);
}

function ReportBody({ report }: { report: Report }) {
	const { currency } = report;
	const stats = [
		{ label: "Spent", value: money(report.cents, currency) },
		{ label: "Orders", value: String(report.orders) },
		{ label: "Items", value: String(report.units) },
		report.saved > 0
			? { label: "Saved", value: money(report.saved, currency) }
			: { label: "Per order", value: money(Math.round(report.cents / report.orders), currency) },
	];
	const notes = [
		report.unpriced > 0 &&
			`${report.unpriced} ${report.unpriced === 1 ? "line has" : "lines have"} no price, so ${report.unpriced === 1 ? "it isn't" : "they aren't"} in the totals.`,
		report.otherCurrencies.size > 0 && `Plus ${formatAmounts(report.otherCurrencies)} in other currencies, not added in.`,
	].filter(Boolean);
	return (
		<>
			<dl className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="report-stats">
				{stats.map((s) => (
					<div key={s.label} className="bg-card flex flex-col rounded-2xl px-4 py-3 shadow-(--shadow-card)">
						<dt className="text-meta text-muted-foreground">{s.label}</dt>
						<dd className="text-title font-semibold tabular-nums">{s.value}</dd>
					</div>
				))}
			</dl>
			{notes.map((n) => (
				<p key={n as string} className="text-meta text-muted-foreground -mt-2">
					{n}
				</p>
			))}

			<section className="bg-card flex flex-col gap-2 rounded-2xl p-4 shadow-(--shadow-card)">
				<h3 className="text-label font-semibold">Spent by {report.unit}</h3>
				<SpendChart buckets={report.buckets} currency={currency} />
			</section>

			<div className="grid gap-4 sm:grid-cols-2">
				<Breakdown title="Where" shares={report.retailers} total={report.cents} currency={currency} testId="report-retailers" />
				<Breakdown title="Which app" shares={report.apps} total={report.cents} currency={currency} testId="report-apps" />
			</div>

			<TopItems report={report} />

			<section className="bg-card flex flex-col gap-1 overflow-x-auto rounded-2xl p-4 shadow-(--shadow-card)">
				<h3 className="text-label font-semibold">Ledger</h3>
				<Ledger report={report} />
			</section>
		</>
	);
}

const H = 180;
const PAD = { top: 10, right: 8, bottom: 22, left: 48 };

/** Spending per bar, one hue from zero: the shape of the period at a glance, with the amount on hover. */
export function SpendChart({ buckets, currency }: { buckets: Bucket[]; currency: string }) {
	const box = useRef<HTMLDivElement>(null);
	const [width, setWidth] = useState(600);
	const [hover, setHover] = useState<number | null>(null);
	useLayoutEffect(() => {
		const el = box.current;
		if (!el) return;
		const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
		ro.observe(el);
		return () => ro.disconnect();
	}, []);
	const ticks = priceTicks(Math.max(...buckets.map((b) => b.cents), 100));
	const top = ticks[ticks.length - 1];
	const plotW = width - PAD.left - PAD.right;
	const plotH = H - PAD.top - PAD.bottom;
	const slot = plotW / buckets.length;
	const gap = Math.min(2, slot * 0.25);
	const barW = Math.max(1, slot - gap * 2);
	const y = (c: number) => PAD.top + plotH - (c / top) * plotH;
	const hovered = hover == null ? null : buckets[hover];

	return (
		<div ref={box} className="relative w-full" data-testid="spend-chart">
			<svg width={width} height={H} role="img" aria-label="Spending across the period">
				{ticks.map((t) => (
					<g key={t}>
						<line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
						<text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
							{money(t, currency).replace(/\.00$/, "")}
						</text>
					</g>
				))}
				{buckets.map((b, i) => {
					const x = PAD.left + i * slot + gap;
					const h = Math.max(0, y(0) - y(b.cents));
					const r = Math.min(4, barW / 2, h);
					return (
						<g key={i}>
							{b.cents > 0 && (
								<path
									d={`M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + barW - r} Q${x + barW},${y(0) - h} ${x + barW},${y(0) - h + r} V${y(0)} Z`}
									fill="var(--s1)"
									opacity={hover == null || hover === i ? 1 : 0.55}
								/>
							)}
							{b.tick && (
								<text x={x + barW / 2} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[11px] tabular-nums">
									{b.tick}
								</text>
							)}
							<rect
								x={PAD.left + i * slot}
								y={PAD.top}
								width={slot}
								height={plotH}
								fill="transparent"
								onPointerEnter={() => setHover(i)}
								onPointerLeave={() => setHover((h) => (h === i ? null : h))}
							/>
						</g>
					);
				})}
			</svg>
			{hovered && (
				<div
					role="tooltip"
					className="bg-popover text-popover-foreground pointer-events-none absolute z-10 flex w-max flex-col gap-0.5 rounded-lg px-2.5 py-1.5 shadow-md ring-1 ring-black/5"
					style={{
						left: Math.min(PAD.left + hover! * slot + slot / 2 + 8, width - 170),
						top: Math.max(0, y(hovered.cents) - 40),
					}}
				>
					<span className="text-label font-semibold tabular-nums">{money(hovered.cents, currency)}</span>
					<span className="text-meta text-muted-foreground">
						{hovered.label}
						{hovered.orders.size > 0 && ` · ${hovered.orders.size} ${hovered.orders.size === 1 ? "order" : "orders"}`}
					</span>
				</div>
			)}
		</div>
	);
}

/** Shares of the spending, largest first, each with a bar to its size. */
export function Breakdown({ title, shares, total, currency, testId }: { title: string; shares: Share[]; total: number; currency: string; testId: string }) {
	const max = Math.max(...shares.map((s) => s.cents), 1);
	return (
		<section className="bg-card flex flex-col gap-2 rounded-2xl p-4 shadow-(--shadow-card)" data-testid={testId}>
			<h3 className="text-label font-semibold">{title}</h3>
			<ul className="flex flex-col gap-2.5">
				{shares.map((s) => (
					<li key={s.key} className="flex flex-col gap-1">
						<span className="text-body flex items-baseline gap-2">
							<span className="min-w-0 flex-1 truncate">{s.label}</span>
							<span className="font-medium tabular-nums">{money(s.cents, currency)}</span>
							<span className="text-meta text-muted-foreground w-9 text-right tabular-nums">{total > 0 ? `${Math.round((s.cents / total) * 100)}%` : "—"}</span>
						</span>
						<span className="bg-muted/60 h-1.5 overflow-hidden rounded-full">
							<span className="block h-full rounded-full" style={{ width: `${(s.cents / max) * 100}%`, background: "var(--s1)" }} />
						</span>
						<span className="text-meta text-muted-foreground">
							{s.orders} {s.orders === 1 ? "order" : "orders"} · {s.units} {s.units === 1 ? "item" : "items"}
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}

/** What the money went on, most first: each opens its price history. */
function TopItems({ report }: { report: Report }) {
	const unit = useVolumeUnit();
	const [all, setAll] = useState(false);
	const shown = all ? report.items : report.items.slice(0, 8);
	if (report.items.length === 0) return null;
	return (
		<section className="bg-card flex flex-col overflow-hidden rounded-2xl shadow-(--shadow-card)" data-testid="report-items">
			<h3 className="text-label px-4 pt-4 pb-2 font-semibold">What it went on</h3>
			<ul className="flex flex-col">
				{shown.map((it) => {
					const tile = lineTile(it.line, unit);
					return (
						<li key={it.key} className="border-t">
							<Link
								href={`/orders/prices?${new URLSearchParams({ item: it.key })}` as Route}
								className="hover:bg-accent/50 flex min-w-0 items-center gap-3 px-4 py-2 outline-none focus-visible:shadow-[inset_var(--focus-ring)]"
							>
								<Thumb content={tile} className="size-9 rounded-lg" />
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="text-label truncate font-medium">{tile.label ?? tile.title}</span>
									<span className="text-meta text-muted-foreground">{it.units} bought</span>
								</span>
								<span className="text-label font-semibold tabular-nums">{money(it.cents, report.currency)}</span>
							</Link>
						</li>
					);
				})}
			</ul>
			{report.items.length > 8 && (
				<button
					type="button"
					onClick={() => setAll((a) => !a)}
					className="text-meta text-brand-ink border-t px-4 py-2.5 text-left outline-none hover:underline focus-visible:shadow-[inset_var(--focus-ring)] print:hidden"
				>
					{all ? "Show fewer" : `Show all ${report.items.length}`}
				</button>
			)}
		</section>
	);
}
