"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowUpRight, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";

import { HeaderMeta } from "@/components/app-shell/header-slots";
import { FilterMenu, matchesFilters, type FilterState } from "@/components/filter-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/segmented";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useVolumeUnit } from "@/components/volume-unit";
import type { VolumeUnitKey } from "@/lib/units";

import { ordersQueryOptions } from "../_data/queries";
import { lineDimensions } from "./line-filters";
import { itemHref, lineTile, lineVariant, money } from "./lines";
import { Thumb } from "./marks";
import { OrdersSkeleton } from "./orders-skeleton";
import { PriceChart, PriceTable, RetailerLegend, Sparkline } from "./price-chart";
import { priceHistories, type PriceHistory } from "./prices-model";

export function PricesContent() {
	return (
		<Suspense fallback={<OrdersSkeleton />}>
			<PricesData />
		</Suspense>
	);
}

function PricesData() {
	const { data: orders } = useSuspenseQuery(ordersQueryOptions);
	return <PricesView histories={useMemo(() => priceHistories(orders), [orders])} />;
}

const retailersOf = (h: PriceHistory) => h.points.map((p) => p.retailer);

type Sort = "bought" | "recent" | "change";
type Show = "repeat" | "all";

const nameOf = (h: PriceHistory, unit: VolumeUnitKey) => {
	const tile = lineTile(h.line, unit);
	const name = tile.label ?? tile.title;
	const sub = lineVariant(h.line as never, unit) ?? (typeof tile.subtitle === "string" ? tile.subtitle : null);
	// A bathroom name already ends in its size ("Shampoo, 250 mL"): don't say it twice.
	return { name, sub: sub && name.includes(sub) ? null : sub, tile };
};

/**
 * What things have cost over time: every item with a priced purchase, its trend at
 * a glance, and, opened, each purchase on a chart and in a table. Items bought more
 * than once lead, since those are the ones with a history to read.
 */
function PricesView({ histories }: { histories: PriceHistory[] }) {
	const unit = useVolumeUnit();
	const router = useRouter();
	const pathname = usePathname();
	const openKey = useSearchParams().get("item");
	const [query, setQuery] = useState("");
	const [sort, setSort] = useState<Sort>("bought");
	const [show, setShow] = useState<Show>("repeat");
	const [filters, setFilters] = useState<FilterState>({});
	const dimensions = useMemo(() => lineDimensions(histories, retailersOf, (h) => [h.line.app]), [histories]);

	const rows = useMemo(() => histories.map((h) => ({ h, ...nameOf(h, unit) })), [histories, unit]);
	const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
	const shown = rows
		.filter(({ h }) => show === "all" || h.points.length > 1)
		.filter(({ h }) => matchesFilters(h, filters, { retailer: retailersOf, app: (x) => x.line.app }))
		.filter(({ name, sub, h }) => {
			const text = `${name} ${sub ?? ""} ${h.points.map((p) => p.retailer).join(" ")}`.toLowerCase();
			return words.every((w) => text.includes(w));
		})
		.sort((a, b) => {
			if (sort === "recent") return b.h.latest.date.getTime() - a.h.latest.date.getTime();
			if (sort === "change") return Math.abs(b.h.change) - Math.abs(a.h.change) || b.h.points.length - a.h.points.length;
			return b.h.points.length - a.h.points.length || b.h.latest.date.getTime() - a.h.latest.date.getTime();
		});
	const repeat = histories.filter((h) => h.points.length > 1).length;
	const open = openKey ? (rows.find((r) => r.h.key === openKey) ?? null) : null;
	const setOpen = (key: string | null) => router.replace((key ? `${pathname}?${new URLSearchParams({ item: key })}` : pathname) as Route, { scroll: false });

	if (histories.length === 0) {
		return <EmptyState icon={<Search className="size-6" />} title="No prices yet" description="Prices show up here once orders have what was paid." />;
	}

	return (
		<div className="flex flex-col gap-4 p-4 sm:p-6">
			<HeaderMeta>
				{repeat} {repeat === 1 ? "item" : "items"} bought more than once
			</HeaderMeta>
			<div className="flex flex-wrap items-center gap-2">
				<div className="relative min-w-48 flex-1">
					<Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
					<input
						type="search"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search items or retailers…"
						aria-label="Search prices"
						className="recessed focus-visible:recessed-focus text-body h-9 w-full rounded-(--control-radius) pr-3 pl-9 outline-none [&::-webkit-search-cancel-button]:hidden"
					/>
				</div>
				<Segmented
					label="Show"
					value={show}
					onValueChange={setShow}
					options={[
						{ value: "repeat", label: "Bought again" },
						{ value: "all", label: "All" },
					]}
				/>
				<Segmented
					label="Sort"
					value={sort}
					onValueChange={setSort}
					options={[
						{ value: "bought", label: "Most bought" },
						{ value: "recent", label: "Recent" },
						{ value: "change", label: "Biggest change" },
					]}
				/>
				<FilterMenu dimensions={dimensions} value={filters} onValueChange={setFilters} />
			</div>

			{shown.length === 0 ? (
				<p className="text-body text-muted-foreground py-8 text-center">Nothing matches.</p>
			) : (
				<ul className="bg-card flex flex-col overflow-hidden rounded-2xl shadow-(--shadow-card)" data-testid="price-list">
					{shown.map(({ h, name, sub, tile }) => (
						<li key={h.key} className="border-b last:border-b-0">
							<button
								type="button"
								onClick={() => setOpen(h.key)}
								className="hover:bg-accent/50 flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left outline-none focus-visible:shadow-[inset_var(--focus-ring)]"
								data-testid="price-row"
							>
								<Thumb content={tile} className="size-11 rounded-xl" />
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="text-label truncate font-semibold">{name}</span>
									<span className="text-meta text-muted-foreground truncate">
										{[sub, `${h.points.length} ${h.points.length === 1 ? "purchase" : "purchases"}`].filter(Boolean).join(" · ")}
									</span>
								</span>
								<Sparkline history={h} className="hidden shrink-0 sm:block" />
								<span className="flex w-24 shrink-0 flex-col items-end">
									<span className="text-label font-semibold tabular-nums">{money(h.latest.cents, h.currency)}</span>
									<span className="text-meta text-muted-foreground tabular-nums">
										{h.low === h.high ? "Same each time" : `${money(h.low, h.currency)}–${money(h.high, h.currency)}`}
									</span>
								</span>
							</button>
						</li>
					))}
				</ul>
			)}

			<Dialog open={!!open} onOpenChange={(next) => !next && setOpen(null)}>
				<DialogContent className="max-h-[88vh] overflow-x-hidden overflow-y-auto sm:max-w-2xl" data-testid="price-dialog">
					{open && <PriceDetail history={open.h} name={open.name} sub={open.sub} />}
				</DialogContent>
			</Dialog>
		</div>
	);
}

function PriceDetail({ history, name, sub }: { history: PriceHistory; name: string; sub: string | null }) {
	const { currency, latest, low, high, change, points } = history;
	const stats = [
		{ label: "Last paid", value: money(latest.cents, currency) },
		{ label: "Lowest", value: money(low, currency) },
		{ label: "Highest", value: money(high, currency) },
		{ label: "Since first", value: points.length > 1 ? `${change > 0 ? "+" : ""}${change}%` : "—" },
	];
	return (
		<div className="flex min-w-0 flex-col gap-4">
			<DialogHeader className="pr-8">
				<DialogTitle>{name}</DialogTitle>
				<DialogDescription>
					{[sub, `${points.length} ${points.length === 1 ? "purchase" : "purchases"}`, `${history.bought} bought`].filter(Boolean).join(" · ")}
				</DialogDescription>
			</DialogHeader>
			<dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
				{stats.map((s) => (
					<div key={s.label} className="bg-muted/40 flex flex-col rounded-xl px-3 py-2">
						<dt className="text-meta text-muted-foreground">{s.label}</dt>
						<dd className="text-title font-semibold tabular-nums">{s.value}</dd>
					</div>
				))}
			</dl>
			<div className="flex flex-col gap-2">
				<span className="text-label font-medium">Paid for one, each time</span>
				<PriceChart history={history} />
				<RetailerLegend history={history} />
			</div>
			<PriceTable history={history} />
			<Link
				href={itemHref(history.line)}
				className="text-meta text-brand-ink inline-flex items-center gap-1 self-start rounded-md outline-none hover:underline focus-visible:shadow-[var(--focus-ring)]"
			>
				Open the item <ArrowUpRight className="size-3.5" />
			</Link>
		</div>
	);
}
