"use client";

import { useMemo, useState } from "react";

import { cn } from "@/lib/utils";

import type { Order } from "../_data/api";
import { addTo, formatAmounts, type Amounts } from "./lines";
import { RetailerMark } from "./marks";

interface RetailerSpend {
	name: string;
	logo: string | null;
	orders: number;
	year: Amounts;
	all: Amounts;
}

const SHOWN = 5;

/** USD first, so retailers rank by what most of the spend is in. */
const usd = (a: Amounts) => a.get("USD") ?? 0;

/**
 * What was spent this year and in all, then per retailer. Each currency is
 * totaled on its own; lines with no price are left out, and said so.
 */
export function OrderSummary({ orders, year }: { orders: readonly Order[]; year: number }) {
	const [expanded, setExpanded] = useState(false);
	const { thisYear, allTime, yearOrders, unpriced, retailers } = useMemo(() => {
		const thisYear: Amounts = new Map();
		const allTime: Amounts = new Map();
		const byRetailer = new Map<string, RetailerSpend>();
		let yearOrders = 0;
		let unpriced = 0;
		for (const order of orders) {
			const inYear = order.date?.getUTCFullYear() === year;
			if (inYear) yearOrders++;
			const id = order.retailer.trim().toLowerCase();
			const r = byRetailer.get(id) ?? { name: order.retailer, logo: order.retailerLogo, orders: 0, year: new Map(), all: new Map() };
			r.orders++;
			for (const line of order.lines) {
				if (line.unitPriceCents == null) {
					unpriced++;
					continue;
				}
				const cents = line.unitPriceCents * line.quantity;
				addTo(allTime, line.currency, cents);
				addTo(r.all, line.currency, cents);
				if (inYear) {
					addTo(thisYear, line.currency, cents);
					addTo(r.year, line.currency, cents);
				}
			}
			byRetailer.set(id, r);
		}
		const retailers = [...byRetailer.values()].sort((a, b) => usd(b.all) - usd(a.all) || b.orders - a.orders);
		return { thisYear, allTime, yearOrders, unpriced, retailers };
	}, [orders, year]);

	const shown = expanded ? retailers : retailers.slice(0, SHOWN);
	return (
		<section aria-labelledby="orders-spend" className="card-surface animate-rise rounded-[18px] p-4 sm:p-5" data-testid="orders-summary">
			<h2 id="orders-spend" className="sr-only">
				Spend
			</h2>
			<div className="grid grid-cols-2 gap-4">
				<Figure label={`This year · ${year}`} amounts={thisYear} detail={`${yearOrders} ${yearOrders === 1 ? "order" : "orders"}`} />
				<Figure label="All time" amounts={allTime} detail={`${orders.length} ${orders.length === 1 ? "order" : "orders"}`} />
			</div>

			<div className="mt-4 border-t pt-3">
				<div className="text-meta text-muted-foreground mb-1 grid grid-cols-[1fr_auto_auto] gap-x-4 px-1 sm:grid-cols-[1fr_4rem_7rem_7rem]">
					<span>Retailer</span>
					<span className="text-right max-sm:hidden">Orders</span>
					<span className="text-right">{year}</span>
					<span className="text-right">All time</span>
				</div>
				<ul className="flex flex-col">
					{shown.map((r) => (
						<li key={r.name} className="text-body grid grid-cols-[1fr_auto_auto] items-center gap-x-4 rounded-lg px-1 py-1.5 sm:grid-cols-[1fr_4rem_7rem_7rem]">
							<span className="flex min-w-0 items-center gap-2">
								<RetailerMark name={r.name} logo={r.logo} className="size-6 rounded-[7px] p-0.5 text-[11px]" />
								<span className="truncate">{r.name}</span>
							</span>
							<span className="text-muted-foreground text-right tabular-nums max-sm:hidden">{r.orders}</span>
							<span className={cn("text-right tabular-nums", !r.year.size && "text-muted-foreground")}>{r.year.size ? formatAmounts(r.year) : "—"}</span>
							<span className="text-right font-medium tabular-nums">{r.all.size ? formatAmounts(r.all) : "—"}</span>
						</li>
					))}
				</ul>
				<div className="mt-1 flex flex-wrap items-center justify-between gap-2 px-1">
					{retailers.length > SHOWN ? (
						<button
							type="button"
							onClick={() => setExpanded(!expanded)}
							className="text-label text-brand-ink rounded-md underline-offset-2 outline-none hover:underline focus-visible:shadow-[var(--focus-ring)]"
						>
							{expanded ? "Show fewer" : `Show all ${retailers.length} retailers`}
						</button>
					) : (
						<span />
					)}
					{unpriced > 0 && (
						<span className="text-meta text-muted-foreground">
							Leaves out {unpriced} {unpriced === 1 ? "line" : "lines"} with no price
						</span>
					)}
				</div>
			</div>
		</section>
	);
}

function Figure({ label, amounts, detail }: { label: string; amounts: Amounts; detail: string }) {
	return (
		<div className="flex min-w-0 flex-col">
			<span className="text-meta text-muted-foreground">{label}</span>
			<span className="text-[24px] leading-tight font-bold tracking-[-0.025em] tabular-nums sm:text-[28px]">{amounts.size ? formatAmounts(amounts) : "—"}</span>
			<span className="text-meta text-muted-foreground">{detail}</span>
		</div>
	);
}
