"use client";

import Link from "next/link";

import { useVolumeUnit } from "@/components/volume-unit";
import { orderHref } from "@/lib/orders";
import { cn } from "@/lib/utils";

import { formatDay, lineTile, lineVariant, money } from "./lines";
import type { Report } from "./report-model";

/**
 * Every line bought in the period, oldest first, with a running balance in the
 * report's currency. Lines in another currency show their own amount and leave the
 * balance alone; lines that came in the box read "Included".
 */
export function Ledger({ report, links = true, className }: { report: Report; links?: boolean; className?: string }) {
	const unit = useVolumeUnit();
	let balance = 0;
	const rows = report.entries.map(({ line, order, date }, i) => {
		const tile = lineTile(line, unit);
		const name = tile.label ?? tile.title;
		const variant = lineVariant(line, unit);
		const amount = line.unitPriceCents == null ? null : line.unitPriceCents * line.quantity;
		if (amount != null && line.currency === report.currency) balance += amount;
		return { key: `${line.app}:${line.id}:${i}`, line, order, date, name, variant: variant && !name.includes(variant) ? variant : null, amount, balance };
	});

	return (
		<table className={cn("text-body w-full border-collapse", className)} data-testid="report-ledger">
			<thead>
				<tr className="text-meta text-muted-foreground text-left [&>th]:py-2 [&>th]:pr-3 [&>th]:font-normal [&>th:last-child]:pr-0">
					<th className="w-[1%] whitespace-nowrap">Date</th>
					<th>Retailer</th>
					<th>Item</th>
					<th className="text-right">Qty</th>
					<th className="text-right">Each</th>
					<th className="text-right">Amount</th>
					<th className="text-right">Balance</th>
				</tr>
			</thead>
			<tbody>
				{rows.map((r) => {
					const date = formatDay(r.date);
					return (
						<tr key={r.key} className="border-t align-top break-inside-avoid [&>td]:py-1.5 [&>td]:pr-3 [&>td:last-child]:pr-0">
							<td className="whitespace-nowrap tabular-nums">
								{links ? (
									<Link href={orderHref(r.order.key)} className="rounded-sm outline-none hover:underline focus-visible:shadow-[var(--focus-ring)]">
										{date}
									</Link>
								) : (
									date
								)}
							</td>
							<td className="max-w-40">
								<span className="block truncate">{r.line.retailer}</span>
								{r.order.orderNumber && <span className="text-meta text-muted-foreground block truncate tabular-nums">{r.order.orderNumber}</span>}
							</td>
							<td className="min-w-0">
								<span className="line-clamp-2">{r.name}</span>
								{r.variant && <span className="text-meta text-muted-foreground block">{r.variant}</span>}
							</td>
							<td className="text-right tabular-nums">{r.line.packSize > 1 ? `${r.line.quantity} × ${r.line.packSize}` : r.line.quantity}</td>
							<td className="text-right whitespace-nowrap tabular-nums">
								{r.line.unitPriceCents == null ? "—" : r.line.unitPriceCents === 0 ? "" : money(r.line.unitPriceCents, r.line.currency)}
							</td>
							<td className="text-right whitespace-nowrap tabular-nums">
								{r.amount == null ? (
									<span className="text-muted-foreground">No price</span>
								) : r.amount === 0 ? (
									<span className="text-muted-foreground">Included</span>
								) : (
									money(r.amount, r.line.currency)
								)}
							</td>
							<td className="text-muted-foreground text-right whitespace-nowrap tabular-nums">{money(r.balance, report.currency)}</td>
						</tr>
					);
				})}
			</tbody>
			<tfoot>
				<tr className="border-t-2 font-semibold [&>td]:py-2">
					<td colSpan={5}>
						{report.entries.length} {report.entries.length === 1 ? "line" : "lines"} · {report.orders} {report.orders === 1 ? "order" : "orders"}
					</td>
					<td colSpan={2} className="text-right tabular-nums">
						{money(report.cents, report.currency)}
					</td>
				</tr>
			</tfoot>
		</table>
	);
}
