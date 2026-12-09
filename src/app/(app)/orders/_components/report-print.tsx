"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo } from "react";

import { Button } from "@/components/ui/button";
import { useVolumeUnit } from "@/components/volume-unit";

import { ordersQueryOptions } from "../_data/queries";
import { formatAmounts, lineTile, money } from "./lines";
import { PALETTE_CSS } from "./price-chart";
import { Ledger } from "./report-ledger";
import { buildReport, datedLines, type Report } from "./report-model";
import { readParams, resolvePeriod, writeParams } from "./report-params";
import { appName, Breakdown, filterLines, SpendChart } from "./report-view";

/**
 * Print always reads as paper: the light palette whatever the app's theme, page
 * margins, and rows that don't split across a page break.
 */
const PRINT_CSS = `
.report-doc.price-viz { --s1:#257de0; --viz-grid: oklch(0.9 0 0); --viz-surface: #fff; }
@page { margin: 14mm 12mm; }
@media print {
	html, body { background: #fff !important; }
	.report-doc { color: #000; }
	.report-doc section { box-shadow: none !important; border: 1px solid oklch(0.88 0 0); break-inside: avoid; }
	.report-doc section.ledger { break-inside: auto; border: 0; padding: 0; }
	.report-doc thead { display: table-header-group; }
	/* The total closes the ledger once, not at the foot of every page. */
	.report-doc tfoot { display: table-row-group; }
	/* Dev-only overlays. */
	.tsqd-parent-container, nextjs-portal { display: none !important; }
	.report-doc tr { break-inside: avoid; }
}
`;

export function ReportPrint() {
	return (
		<Suspense fallback={<p className="text-muted-foreground p-8">Preparing the report…</p>}>
			<ReportPrintData />
		</Suspense>
	);
}

function ReportPrintData() {
	const { data: orders } = useSuspenseQuery(ordersQueryOptions);
	const sp = useSearchParams();
	const params = useMemo(() => readParams(new URLSearchParams(sp.toString())), [sp]);
	const lines = useMemo(() => filterLines(datedLines(orders), params), [orders, params]);
	const period = useMemo(() => resolvePeriod(params, lines), [params, lines]);
	const report = useMemo(() => buildReport(lines, period, appName), [lines, period]);
	const back = `/orders/report?${writeParams(params)}` as Route;
	const filterNote = [
		params.filters.retailer?.length && `Retailer: ${params.filters.retailer.join(", ")}`,
		params.filters.app?.length && `App: ${params.filters.app.map((a) => appName(a as never)).join(", ")}`,
	].filter(Boolean);

	// Open the print dialog once, when the page has laid out (charts measure themselves first).
	useEffect(() => {
		const t = setTimeout(() => window.print(), 400);
		return () => clearTimeout(t);
	}, []);

	return (
		<div
			className="report-doc price-viz mx-auto flex w-full max-w-4xl flex-col gap-5 bg-white p-6 text-black print:max-w-none print:p-0"
			data-testid="report-print"
		>
			<style>{PALETTE_CSS + PRINT_CSS}</style>
			<div className="flex items-center gap-2 print:hidden">
				<Button variant="ghost" render={<Link href={back} />} nativeButton={false}>
					<ArrowLeft data-icon="inline-start" /> Back to Report
				</Button>
				<Button className="ml-auto" onClick={() => window.print()}>
					<Printer data-icon="inline-start" /> Print
				</Button>
			</div>

			<header className="flex flex-col gap-0.5 border-b pb-3">
				<span className="text-meta text-muted-foreground">Trove · Orders report</span>
				<h1 className="text-2xl font-semibold tabular-nums">{period.label}</h1>
				<span className="text-meta text-muted-foreground">
					{[...filterNote, `Made ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`].join(" · ")}
				</span>
			</header>

			{report.entries.length === 0 ? <p className="text-body text-muted-foreground">Nothing bought in {period.label}.</p> : <PrintBody report={report} />}
		</div>
	);
}

function PrintBody({ report }: { report: Report }) {
	const unit = useVolumeUnit();
	const { currency } = report;
	const stats = [
		{ label: "Spent", value: money(report.cents, currency) },
		{ label: "Orders", value: String(report.orders) },
		{ label: "Items", value: String(report.units) },
		{ label: "Saved", value: report.saved > 0 ? money(report.saved, currency) : "—" },
	];
	return (
		<>
			<dl className="grid grid-cols-4 gap-2">
				{stats.map((s) => (
					<div key={s.label} className="flex flex-col rounded-xl border px-3 py-2">
						<dt className="text-meta text-muted-foreground">{s.label}</dt>
						<dd className="text-title font-semibold tabular-nums">{s.value}</dd>
					</div>
				))}
			</dl>
			{(report.unpriced > 0 || report.otherCurrencies.size > 0) && (
				<p className="text-meta text-muted-foreground -mt-2">
					{[
						report.unpriced > 0 && `${report.unpriced} unpriced ${report.unpriced === 1 ? "line" : "lines"} not in the totals.`,
						report.otherCurrencies.size > 0 && `Plus ${formatAmounts(report.otherCurrencies)} in other currencies.`,
					]
						.filter(Boolean)
						.join(" ")}
				</p>
			)}

			<section className="flex flex-col gap-2 rounded-2xl border p-4">
				<h2 className="text-label font-semibold">Spent by {report.unit}</h2>
				<SpendChart buckets={report.buckets} currency={currency} />
			</section>

			<div className="grid grid-cols-2 gap-4">
				<Breakdown title="Where" shares={report.retailers} total={report.cents} currency={currency} testId="print-retailers" />
				<Breakdown title="Which app" shares={report.apps} total={report.cents} currency={currency} testId="print-apps" />
			</div>

			<section className="flex flex-col gap-1 rounded-2xl border p-4">
				<h2 className="text-label font-semibold">What it went on</h2>
				<table className="text-body w-full">
					<tbody>
						{report.items.map((it) => {
							const tile = lineTile(it.line, unit);
							return (
								<tr key={it.key} className="border-t first:border-t-0 [&>td]:py-1">
									<td>{tile.label ?? tile.title}</td>
									<td className="text-muted-foreground w-24 text-right tabular-nums">{it.units} bought</td>
									<td className="w-28 text-right font-medium tabular-nums">{money(it.cents, currency)}</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</section>

			<section className="ledger flex flex-col gap-1">
				<h2 className="text-label font-semibold">Ledger</h2>
				<Ledger report={report} links={false} />
			</section>
		</>
	);
}
