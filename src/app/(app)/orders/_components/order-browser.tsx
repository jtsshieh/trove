"use client";

import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useVolumeUnit } from "@/components/volume-unit";
import { cn } from "@/lib/utils";

import type { Order } from "../_data/api";
import { formatAmounts, formatDay, lineTile, orderTotals } from "./lines";
import { RetailerMark, Thumb } from "./marks";

const fold = (s: string) => s.trim().toLowerCase();

/**
 * Every order, to pick one a new line joins: searchable by store, number or what's
 * in it, newest first by year, each showing what it holds and what it came to.
 * Opens on the store already typed, with a switch to see every store.
 */
export function OrderBrowser({
	open,
	onOpenChange,
	orders,
	store,
	selectedKey,
	onPick,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	orders: readonly Order[];
	/** The store typed in the form, if it's one already ordered from. */
	store: string | null;
	selectedKey: string | null;
	onPick: (order: Order) => void;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[80vh] flex-col gap-3 sm:max-w-lg" data-testid="order-browser">
				<OrderList orders={orders} store={store} selectedKey={selectedKey} onPick={onPick} />
			</DialogContent>
		</Dialog>
	);
}

function OrderList({
	orders,
	store,
	selectedKey,
	onPick,
}: {
	orders: readonly Order[];
	store: string | null;
	selectedKey: string | null;
	onPick: (order: Order) => void;
}) {
	const unit = useVolumeUnit();
	const [query, setQuery] = useState("");
	const [onlyStore, setOnlyStore] = useState(true);
	const field = useRef<HTMLInputElement>(null);
	// The list mounts with each opening, so it starts fresh: the field ready, on the typed store.
	useEffect(() => {
		requestAnimationFrame(() => field.current?.focus());
	}, []);

	const rows = useMemo(
		() =>
			[...orders]
				.sort((a, b) => (b.date ? new Date(b.date).getTime() : 0) - (a.date ? new Date(a.date).getTime() : 0))
				.map((order) => {
					const tiles = order.lines.map((l) => lineTile(l, unit));
					const names = tiles.map((t) => t.label ?? t.title);
					return {
						order,
						tiles,
						names,
						total: formatAmounts(orderTotals(order.lines).paid),
						haystack: fold([order.retailer, order.orderNumber ?? "", order.date ? formatDay(new Date(order.date)) : "", ...names].join(" ")),
					};
				}),
		[orders, unit],
	);
	const scoped = store && onlyStore ? rows.filter((r) => fold(r.order.retailer) === fold(store)) : rows;
	const words = fold(query).split(/\s+/).filter(Boolean);
	const shown = scoped.filter((r) => words.every((w) => r.haystack.includes(w)));
	const byYear = new Map<string, typeof shown>();
	for (const row of shown) {
		const year = row.order.date ? String(new Date(row.order.date).getUTCFullYear()) : "Undated";
		byYear.set(year, [...(byYear.get(year) ?? []), row]);
	}

	return (
		<>
			<DialogHeader>
				<DialogTitle>Add to an order</DialogTitle>
				<DialogDescription>Pick the order this was part of. It takes that order&apos;s store, number and date.</DialogDescription>
			</DialogHeader>
			<div className="flex items-center gap-2">
				<div className="relative min-w-0 flex-1">
					<Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
					<input
						ref={field}
						type="search"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Store, order number, or something in it"
						aria-label="Find an order"
						className="recessed focus-visible:recessed-focus text-body h-9 w-full rounded-(--control-radius) pr-3 pl-9 outline-none [&::-webkit-search-cancel-button]:hidden"
					/>
				</div>
			</div>
			{store && (
				<div className="flex gap-1.5" role="radiogroup" aria-label="Which stores">
					{[
						{ on: true, label: store },
						{ on: false, label: "Every store" },
					].map(({ on, label }) => (
						<button
							key={label}
							type="button"
							role="radio"
							aria-checked={onlyStore === on}
							onClick={() => setOnlyStore(on)}
							className={cn(
								"text-meta rounded-full px-2.5 py-1 shadow-[0_0_0_0.5px_rgb(0_0_0/0.14)] outline-none focus-visible:shadow-[var(--focus-ring)]",
								onlyStore === on ? "bg-brand text-brand-foreground" : "bg-card hover:bg-accent",
							)}
						>
							{label}
						</button>
					))}
				</div>
			)}
			<div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2" role="listbox" aria-label="Orders">
				{shown.length === 0 && <p className="text-meta text-muted-foreground px-1 py-6 text-center">No orders match.</p>}
				{[...byYear].map(([year, list]) => (
					<section key={year} className="flex flex-col gap-0.5 pb-2">
						<h3 className="text-meta text-muted-foreground sticky top-0 z-10 bg-(--popover) px-1 py-1 font-semibold">{year}</h3>
						{list.map(({ order, tiles, names, total }) => {
							const selected = order.key === selectedKey;
							return (
								<button
									key={order.key}
									type="button"
									role="option"
									aria-selected={selected}
									aria-label={[order.retailer, order.date && formatDay(new Date(order.date)), order.orderNumber && `#${order.orderNumber}`]
										.filter(Boolean)
										.join(" ")}
									onClick={() => onPick(order)}
									className={cn(
										"flex w-full min-w-0 items-center gap-3 rounded-xl px-2 py-2 text-left outline-none focus-visible:shadow-[var(--focus-ring)]",
										selected ? "bg-brand/[0.1]" : "hover:bg-accent/60",
									)}
								>
									<RetailerMark name={order.retailer} logo={order.retailerLogo} className="size-9 rounded-[10px] text-[12px]" />
									<span className="flex min-w-0 flex-1 flex-col">
										<span className="text-label flex min-w-0 items-baseline gap-1.5">
											<span className="shrink-0 font-semibold">{order.date ? formatDay(new Date(order.date)) : "Undated"}</span>
											{order.orderNumber && <span className="text-muted-foreground truncate font-mono text-[12px]">#{order.orderNumber}</span>}
										</span>
										<span className="text-meta text-muted-foreground truncate">
											{(!store || !onlyStore) && `${order.retailer} · `}
											{names.slice(0, 2).join(", ")}
											{names.length > 2 && ` +${names.length - 2}`}
										</span>
									</span>
									<span aria-hidden className="flex shrink-0 -space-x-2 max-sm:hidden">
										{tiles.slice(0, 3).map((tile, i) => (
											<Thumb key={i} content={tile} className="size-8 rounded-lg ring-2 ring-(--popover)" />
										))}
									</span>
									{total && <span className="text-meta w-16 shrink-0 text-right tabular-nums">{total}</span>}
								</button>
							);
						})}
					</section>
				))}
			</div>
		</>
	);
}
