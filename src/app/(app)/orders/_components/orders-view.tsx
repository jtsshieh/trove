"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, LayoutGrid, Plus, ReceiptText, Search, Store, X } from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { HeaderActions, HeaderMeta } from "@/components/app-shell/header-slots";
import { Button } from "@/components/ui/button";
import { FilterMenu, matchesFilters, type FilterDimension, type FilterState } from "@/components/filter-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { useVolumeUnit } from "@/components/volume-unit";
import { getApp } from "@/lib/apps";
import { orderHref } from "@/lib/orders";
import type { VolumeUnitKey } from "@/lib/units";

import type { Order, OrderApp } from "../_data/api";
import { ordersQueryOptions } from "../_data/queries";
import { formatAmounts, formatDay, lineTile, lineVariant, orderTotals } from "./lines";
import { RetailerMark, Thumb } from "./marks";
import { NewOrderDialog } from "./new-order-dialog";
import { OrderDialog } from "./order-dialog";
import { OrderSummary } from "./order-summary";
import { OrdersSkeleton } from "./orders-skeleton";

const APP_ORDER: OrderApp[] = ["closet", "electronics", "gear", "home", "bathroom"];
const NO_DATE = "none";
const THUMBS = 4;

export function OrdersContent() {
	return (
		<Suspense fallback={<OrdersSkeleton />}>
			<OrdersData />
		</Suspense>
	);
}

function OrdersData() {
	const { data: orders } = useSuspenseQuery(ordersQueryOptions);
	return <OrdersView orders={orders} />;
}

const yearOf = (order: Order) => (order.date ? String(order.date.getUTCFullYear()) : NO_DATE);

/** Everything a search can match: the retailer, the order number, and each item's name and size. */
function searchText(order: Order, unit: VolumeUnitKey) {
	const items = order.lines.flatMap((l) => {
		const tile = lineTile(l, unit);
		return [tile.label ?? tile.title, typeof tile.subtitle === "string" ? tile.subtitle : null, lineVariant(l, unit)];
	});
	return [order.retailer, order.orderNumber, ...items].filter(Boolean).join(" ").toLowerCase();
}

function OrdersView({ orders }: { orders: Order[] }) {
	const unit = useVolumeUnit();
	const router = useRouter();
	const pathname = usePathname();
	const params = useSearchParams();
	const openKey = params.get("order");
	// An item's own "Add an order" lands here with it: "closet:abc".
	const addItem = params.get("add");
	const [creating, setCreating] = useState(false);
	const retailers = useMemo(() => [...new Set(orders.map((o) => o.retailer))].sort((a, b) => a.localeCompare(b)), [orders]);
	const [query, setQuery] = useState("");
	const [filters, setFilters] = useState<FilterState>({});
	// The year the summary counts as "this year"; orders are dated by UTC day (see orderDay).
	const [year] = useState(() => new Date().getUTCFullYear());

	// An edit that changes an order's retailer, number or date changes its key: the
	// dialog follows it there, and the old key going missing in between isn't an error.
	const [rekeyed, setRekeyed] = useState<{ from: string; to: string } | null>(null);
	if (rekeyed && openKey === rekeyed.to && orders.some((o) => o.key === rekeyed.to)) setRekeyed(null);
	const lookFor = rekeyed && openKey === rekeyed.from ? rekeyed.to : openKey;
	const open = lookFor ? (orders.find((o) => o.key === lookFor) ?? orders.find((o) => o.key === openKey) ?? null) : null;
	const setOpen = (order: Order | null) => router.replace(order ? orderHref(order.key) : (pathname as Route), { scroll: false });

	useEffect(() => {
		if (openKey && !rekeyed && !orders.some((o) => o.key === openKey)) {
			toast.error("That order isn't in your records", { id: "order-missing" });
			router.replace(pathname as Route, { scroll: false });
		}
	}, [openKey, orders, router, pathname, rekeyed]);

	const texts = useMemo(() => new Map(orders.map((o) => [o.key, searchText(o, unit)])), [orders, unit]);

	const dimensions = useMemo<FilterDimension[]>(() => {
		const tally = (values: (o: Order) => string[]) => {
			const counts = new Map<string, number>();
			for (const o of orders) for (const v of new Set(values(o))) counts.set(v, (counts.get(v) ?? 0) + 1);
			return counts;
		};
		const retailers = tally((o) => [o.retailer]);
		const years = tally((o) => [yearOf(o)]);
		const apps = tally((o) => o.lines.map((l) => l.app));
		return [
			{
				key: "retailer",
				label: "Retailer",
				icon: <Store />,
				options: [...retailers].sort(([a], [b]) => a.localeCompare(b)).map(([value, count]) => ({ value, label: value, count })),
			},
			{
				key: "year",
				label: "Year",
				icon: <CalendarDays />,
				options: [...years]
					.sort(([a], [b]) => (a === NO_DATE ? 1 : b === NO_DATE ? -1 : b.localeCompare(a)))
					.map(([value, count]) => ({ value, label: value === NO_DATE ? "No date" : value, count })),
			},
			{
				key: "app",
				label: "App",
				icon: <LayoutGrid />,
				options: APP_ORDER.filter((a) => apps.has(a)).map((value) => ({ value, label: getApp(value)!.name, count: apps.get(value) })),
			},
		];
	}, [orders]);

	const visible = useMemo(() => {
		const q = query.trim().toLowerCase();
		return orders.filter(
			(o) =>
				(!q || q.split(/\s+/).every((word) => texts.get(o.key)!.includes(word))) &&
				matchesFilters(o, filters, { retailer: (x) => x.retailer, year: yearOf, app: (x) => x.lines.map((l) => l.app) }),
		);
	}, [orders, texts, query, filters]);

	// Newest first, a section per year; orders with no date come last.
	const byYear = useMemo(() => {
		const groups = new Map<string, Order[]>();
		for (const o of visible) groups.set(yearOf(o), [...(groups.get(yearOf(o)) ?? []), o]);
		return [...groups];
	}, [visible]);

	return (
		<>
			<HeaderMeta>
				{orders.length} {orders.length === 1 ? "order" : "orders"}
			</HeaderMeta>
			<HeaderActions>
				<Button size="sm" onClick={() => setCreating(true)}>
					<Plus /> New order
				</Button>
			</HeaderActions>
			<OrderDialog
				order={open}
				onOpenChange={(next) => !next && setOpen(null)}
				onRekey={(from, to) => {
					setRekeyed({ from, to });
					router.replace(orderHref(to), { scroll: false });
				}}
			/>
			<NewOrderDialog
				open={creating || !!addItem}
				initialItem={addItem}
				retailers={retailers}
				onOpenChange={(next) => {
					setCreating(next);
					if (!next && addItem) router.replace(pathname as Route, { scroll: false });
				}}
			/>

			{orders.length === 0 ? (
				<EmptyState
					icon={<ReceiptText />}
					title="No orders yet"
					description="Add one with New order, or buy supplies with a retailer in Inventory, and it shows up here."
				/>
			) : (
				<div className="flex flex-col gap-6">
					<OrderSummary orders={orders} year={year} />

					<div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
						<div className="relative min-w-0 sm:w-80">
							<Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
							<input
								type="search"
								value={query}
								onChange={(e) => setQuery(e.target.value)}
								placeholder="Search retailer, order #, item…"
								aria-label="Search orders"
								className="recessed focus-visible:recessed-focus text-body h-9 w-full rounded-(--control-radius) pr-8 pl-9 outline-none [&::-webkit-search-cancel-button]:hidden"
							/>
							{query && (
								<button
									type="button"
									onClick={() => setQuery("")}
									aria-label="Clear search"
									className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded-md"
								>
									<X className="size-3.5" />
								</button>
							)}
						</div>
						<FilterMenu dimensions={dimensions} value={filters} onValueChange={setFilters} />
					</div>

					{byYear.length === 0 ? (
						<EmptyState icon={<Search />} title="No orders match" description="Try another search, or clear a filter." />
					) : (
						byYear.map(([y, group]) => <YearSection key={y} year={y} orders={group} onOpen={setOpen} />)
					)}
				</div>
			)}
		</>
	);
}

function YearSection({ year, orders, onOpen }: { year: string; orders: Order[]; onOpen: (order: Order) => void }) {
	const paid = useMemo(() => {
		const all = orderTotals(orders.flatMap((o) => o.lines)).paid;
		return all.size ? formatAmounts(all) : null;
	}, [orders]);
	return (
		<section aria-labelledby={`orders-${year}`}>
			<h2 id={`orders-${year}`} className="text-heading mb-2.5 flex items-baseline gap-2 px-1">
				{year === NO_DATE ? "No date" : year}
				<span className="text-meta text-muted-foreground font-normal tabular-nums">
					{orders.length} {orders.length === 1 ? "order" : "orders"}
					{paid && ` · ${paid}`}
				</span>
			</h2>
			<ul className="flex flex-col gap-2">
				{orders.map((order, i) => (
					<OrderRow key={order.key} order={order} index={i} onOpen={onOpen} />
				))}
			</ul>
		</section>
	);
}

/** One order: who and when, how many and how much, and a peek at what was in it. Opens its lines. */
function OrderRow({ order, index, onOpen }: { order: Order; index: number; onOpen: (order: Order) => void }) {
	const unit = useVolumeUnit();
	const { paid, units, unpriced } = orderTotals(order.lines);
	const tiles = order.lines.map((l) => lineTile(l, unit));
	return (
		<li className="animate-rise" style={{ animationDelay: `${Math.min(index, 10) * 25}ms` }}>
			<button
				type="button"
				onClick={() => onOpen(order)}
				data-testid="order-row"
				aria-label={`${order.retailer} order${order.orderNumber ? ` ${order.orderNumber}` : ""}${order.date ? `, ${formatDay(order.date)}` : ""}`}
				className="app-row grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-[16px] p-3 text-left outline-none focus-visible:shadow-[var(--focus-ring)] sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
			>
				<RetailerMark name={order.retailer} logo={order.retailerLogo} />
				<span className="flex min-w-0 flex-col">
					<span className="text-label truncate font-semibold">{order.retailer}</span>
					<span className="text-meta text-muted-foreground flex min-w-0 gap-1.5">
						<span className="shrink-0">{order.date ? formatDay(order.date) : "No date"}</span>
						{order.orderNumber && (
							<>
								<span aria-hidden>·</span>
								<span className="truncate font-mono">#{order.orderNumber}</span>
							</>
						)}
					</span>
					{/* What was in it, by name, so an order reads without opening it. */}
					<span className="text-meta text-foreground/75 truncate">{[...new Set(tiles.map((t) => t.label ?? t.title))].join(", ")}</span>
				</span>
				{/* On a phone the photos take their own line under the row's facts. */}
				<span className="order-last col-span-2 col-start-2 flex items-center gap-1 sm:order-none sm:col-span-1 sm:col-start-auto" aria-hidden>
					{tiles.slice(0, THUMBS).map((t, i) => (
						<Thumb key={i} content={t} className="max-sm:size-8 max-sm:rounded-md" />
					))}
					{tiles.length > THUMBS && <span className="text-meta text-muted-foreground w-7 text-center tabular-nums">+{tiles.length - THUMBS}</span>}
				</span>
				<span className="flex w-24 flex-col items-end text-right sm:w-28">
					<span className="text-label font-semibold tabular-nums">{paid.size ? formatAmounts(paid) : "No price"}</span>
					<span className="text-meta text-muted-foreground tabular-nums">
						{units} {units === 1 ? "item" : "items"}
						{unpriced > 0 && paid.size > 0 && ` · ${unpriced} unpriced`}
					</span>
				</span>
			</button>
		</li>
	);
}
