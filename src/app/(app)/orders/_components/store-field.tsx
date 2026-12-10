"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ListPlus, Plus, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brandLogoSrc } from "@/lib/brand-logos";
import { cn } from "@/lib/utils";

import type { Order } from "../_data/api";
import { ordersQueryOptions } from "../_data/queries";
import { formatDay } from "./lines";
import { RetailerMark } from "./marks";
import { OrderBrowser } from "./order-browser";

/** Where something was bought, as the order forms hold it. The day is "yyyy-MM-dd" or "". */
export interface StoreValue {
	retailer: string;
	orderNumber: string;
	day: string;
}

const fold = (s: string) => s.trim().toLowerCase();
const dayOf = (date: Date | string | null) => (date ? format(new Date(date), "yyyy-MM-dd") : "");

interface Store {
	name: string;
	logo: string | null;
	orders: Order[];
}

/** The stores already ordered from, most-used first, each with its orders newest first. */
function useStores(): Store[] {
	const { data: orders } = useQuery(ordersQueryOptions);
	return useMemo(() => {
		const byName = new Map<string, Store>();
		for (const order of orders ?? []) {
			const key = fold(order.retailer);
			const store = byName.get(key) ?? { name: order.retailer, logo: order.retailerLogo, orders: [] };
			store.logo ??= order.retailerLogo;
			store.orders.push(order);
			byName.set(key, store);
		}
		const time = (o: Order) => (o.date ? new Date(o.date).getTime() : 0);
		for (const store of byName.values()) store.orders.sort((a, b) => time(b) - time(a));
		return [...byName.values()].sort((a, b) => b.orders.length - a.orders.length || a.name.localeCompare(b.name));
	}, [orders]);
}

/**
 * The store, order number and day of an order line. Typing a store suggests the
 * ones already ordered from, with their marks; a name that isn't one yet says a
 * new store starts with it. A line starts a new order, or joins one picked from
 * the order browser: that fills in its store, number and day.
 */
export function StoreFields({
	value,
	onChange,
	idPrefix,
	focusFirst,
	disabled,
	offerOrders = true,
}: {
	value: StoreValue;
	onChange: (next: StoreValue) => void;
	idPrefix?: string;
	/** Focus the store when the form opens. */
	focusFirst?: boolean;
	disabled?: boolean;
	/** Offer the store's recent orders to add to; off when editing an order's own header. */
	offerOrders?: boolean;
}) {
	const stores = useStores();
	const orders = useMemo(() => stores.flatMap((st) => st.orders), [stores]);
	const [browsing, setBrowsing] = useState(false);
	const fallback = useId();
	const id = idPrefix ?? fallback;
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(0);
	const set = (patch: Partial<StoreValue>) => onChange({ ...value, ...patch });
	const field = useRef<HTMLInputElement>(null);
	useEffect(() => {
		if (focusFirst) field.current?.focus();
	}, [focusFirst]);

	const typed = fold(value.retailer);
	const known = stores.find((s) => fold(s.name) === typed) ?? null;
	const suggestions = typed ? stores.filter((s) => fold(s.name).includes(typed) && fold(s.name) !== typed).slice(0, 6) : stores.slice(0, 6);
	const showList = open && suggestions.length > 0;
	const newLogo = !known && typed ? brandLogoSrc({ name: typed.replace(/\.com$/, "") }) : null;

	const pick = (store: Store) => {
		set({ retailer: store.name });
		setOpen(false);
	};
	const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		if (!showList) return;
		if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			const step = e.key === "ArrowDown" ? 1 : -1;
			setActive((i) => (i + step + suggestions.length) % suggestions.length);
		} else if (e.key === "Enter") {
			e.preventDefault();
			pick(suggestions[Math.min(active, suggestions.length - 1)]);
		} else if (e.key === "Escape") {
			e.stopPropagation();
			setOpen(false);
		}
	};

	const chosen = known?.orders.find((o) =>
		value.orderNumber.trim() ? o.orderNumber === value.orderNumber.trim() : !o.orderNumber && dayOf(o.date) === value.day,
	);

	return (
		<div className="flex flex-col gap-2">
			<div className="relative flex flex-col gap-1">
				<label htmlFor={`${id}-store`} className="text-meta text-muted-foreground">
					Store
				</label>
				<div className="relative">
					<span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2">
						<RetailerMark name={value.retailer || "?"} logo={known?.logo ?? newLogo} className="size-6 rounded-[7px] text-[11px]" />
					</span>
					<Input
						id={`${id}-store`}
						ref={field}
						role="combobox"
						aria-expanded={showList}
						aria-controls={`${id}-stores`}
						aria-autocomplete="list"
						autoComplete="off"
						disabled={disabled}
						value={value.retailer}
						onChange={(e) => {
							set({ retailer: e.target.value });
							setOpen(true);
							setActive(0);
						}}
						onFocus={() => setOpen(true)}
						onBlur={() => setOpen(false)}
						onKeyDown={onKeyDown}
						className="pl-10"
					/>
				</div>
				{showList && (
					<ul
						id={`${id}-stores`}
						role="listbox"
						aria-label="Stores"
						className="glass animate-rise absolute top-full right-0 left-0 z-50 mt-1 flex flex-col rounded-[12px] p-1.5"
					>
						{suggestions.map((store, i) => (
							<li
								key={store.name}
								role="option"
								aria-selected={i === active}
								// Picks before the field's blur closes the list.
								onPointerDown={(e) => {
									e.preventDefault();
									pick(store);
								}}
								onPointerEnter={() => setActive(i)}
								className={cn("text-label flex cursor-pointer items-center gap-2.5 rounded-[8px] px-2 py-1.5", i === active && "bg-brand/[0.1]")}
							>
								<RetailerMark name={store.name} logo={store.logo} className="size-6 rounded-[7px] text-[11px]" />
								<span className="min-w-0 flex-1 truncate font-medium">{store.name}</span>
								<span className="text-meta text-muted-foreground tabular-nums">
									{store.orders.length} {store.orders.length === 1 ? "order" : "orders"}
								</span>
							</li>
						))}
					</ul>
				)}
				{typed && !known && !showList && (
					<p className="text-meta text-muted-foreground flex items-center gap-1">
						<Plus className="size-3.5" /> A new store: &ldquo;{value.retailer.trim()}&rdquo;
					</p>
				)}
			</div>

			{offerOrders && orders.length > 0 && (
				<div className="flex flex-col gap-1">
					<span className="text-meta text-muted-foreground">Order</span>
					<div className="raised flex min-h-12 items-center gap-2.5 rounded-xl py-1.5 pr-1.5 pl-2.5" data-testid="order-choice">
						{chosen ? (
							<>
								<RetailerMark name={chosen.retailer} logo={chosen.retailerLogo} className="size-7 rounded-[8px] text-[11px]" />
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="text-label truncate font-semibold">{chosen.date ? formatDay(new Date(chosen.date)) : "Undated order"}</span>
									<span className="text-meta text-muted-foreground truncate">
										{chosen.orderNumber && <span className="font-mono text-[11.5px]">#{chosen.orderNumber} · </span>}
										{chosen.lines.length} {chosen.lines.length === 1 ? "item" : "items"} already in it
									</span>
								</span>
								<Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => setBrowsing(true)}>
									Change
								</Button>
								<Button
									type="button"
									size="icon-sm"
									variant="ghost"
									aria-label="Make it a new order"
									disabled={disabled}
									onClick={() => set({ orderNumber: "", day: "" })}
								>
									<X />
								</Button>
							</>
						) : (
							<>
								<span className="text-label text-muted-foreground flex flex-1 items-center gap-1.5 whitespace-nowrap">
									<Plus className="size-3.5" /> New order
								</span>
								<Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => setBrowsing(true)}>
									<ListPlus /> Add to an order…
								</Button>
							</>
						)}
					</div>
					<OrderBrowser
						open={browsing}
						onOpenChange={setBrowsing}
						orders={orders}
						store={known?.name ?? null}
						selectedKey={chosen?.key ?? null}
						onPick={(order) => {
							onChange({ retailer: order.retailer, orderNumber: order.orderNumber ?? "", day: dayOf(order.date) });
							setBrowsing(false);
						}}
					/>
				</div>
			)}

			<div className="grid grid-cols-2 gap-2">
				<div className="flex min-w-0 flex-col gap-1">
					<label htmlFor={`${id}-number`} className="text-meta text-muted-foreground">
						Order #
					</label>
					<Input
						id={`${id}-number`}
						className="font-mono"
						spellCheck={false}
						disabled={disabled}
						value={value.orderNumber}
						onChange={(e) => set({ orderNumber: e.target.value })}
					/>
				</div>
				<div className="flex min-w-0 flex-col gap-1">
					<label htmlFor={`${id}-date`} className="text-meta text-muted-foreground">
						Date
					</label>
					<Input id={`${id}-date`} type="date" disabled={disabled} value={value.day} onChange={(e) => set({ day: e.target.value })} />
				</div>
			</div>
		</div>
	);
}
