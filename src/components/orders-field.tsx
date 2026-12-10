"use client";

import { format } from "date-fns";
import { ArrowUpRight, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { orderHref, orderKey } from "@/lib/orders";
import { cn } from "@/lib/utils";

/** One order an item's units came from, as the form holds it. */
export interface OrderDraft {
	retailer: string;
	orderNumber?: string | null;
	orderedAt?: Date | null;
	/** How many units (or packs) were bought. */
	quantity: number;
	/** Pieces in each pack: 6 for a 6-pack of socks. Prices are per pack. */
	packSize?: number;
	/** What one unit (or pack) cost, in cents, after discounts. */
	unitPriceCents?: number | null;
	/** What one unit cost before any sale or discount, in cents. */
	listPriceCents?: number | null;
	currency?: string;
}

const money = (cents: number, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);

/** How much below its original price a unit sold, as a whole percent, or null. */
export function percentOff(order: Pick<OrderDraft, "unitPriceCents" | "listPriceCents">): number | null {
	const { unitPriceCents: paid, listPriceCents: list } = order;
	if (paid == null || !list || paid >= list) return null;
	return Math.round((1 - paid / list) * 100);
}

/** How a kind of item is counted: "pair"/"pairs" for socks, "piece"/"pieces" otherwise. */
export interface CountWord {
	one: string;
	many: string;
}

const PIECE: CountWord = { one: "piece", many: "pieces" };

/** Every piece the orders brought in: packs times their size. */
export function orderedPieces(orders: readonly Pick<OrderDraft, "quantity" | "packSize">[]): number {
	return orders.reduce((sum, o) => sum + o.quantity * (o.packSize ?? 1), 0);
}

/** "2 × 6-pack", "6-pack", or "3": how an order line was bought. */
export function packLabel({ quantity, packSize = 1 }: Pick<OrderDraft, "quantity" | "packSize">): string {
	if (packSize <= 1) return String(quantity);
	return quantity > 1 ? `${quantity} × ${packSize}-pack` : `${packSize}-pack`;
}

/** "$58.00 in all · $14.00 off", or null when no prices were entered. */
export function ordersTotal(orders: readonly OrderDraft[]): string | null {
	const priced = orders.filter((o) => o.unitPriceCents != null);
	if (!priced.length) return null;
	const currency = priced[0].currency;
	const cents = priced.reduce((sum, o) => sum + (o.unitPriceCents ?? 0) * o.quantity, 0);
	const saved = priced.reduce((sum, o) => sum + Math.max(0, (o.listPriceCents ?? 0) - (o.unitPriceCents ?? 0)) * o.quantity, 0);
	return saved ? `${money(cents, currency)} in all · ${money(saved, currency)} off` : `${money(cents, currency)} in all`;
}

/** One of an item's saved orders, as its dialog lists it. */
export type SavedOrder = OrderDraft & { id?: string };

/**
 * The orders an item came from, read-only: each one links to its order in the
 * Orders app, where orders are added and edited, and "Add an order" starts one
 * there with this item.
 */
export function ItemOrders({
	orders,
	app,
	itemId,
	unit = PIECE,
	className,
}: {
	orders: readonly SavedOrder[];
	/** The app the item is in, as the Orders app names it. */
	app: "closet" | "electronics" | "gear" | "containers" | "home";
	itemId: string;
	/** What one of the pieces is called, for a multipack's count. */
	unit?: CountWord;
	className?: string;
}) {
	const total = ordersTotal(orders);
	const pieces = orderedPieces(orders);
	const anyPacks = orders.some((o) => (o.packSize ?? 1) > 1);
	const summary = [anyPacks ? `${pieces} ${pieces === 1 ? unit.one : unit.many}` : null, total].filter(Boolean).join(" · ");
	return (
		<section aria-label="Orders" className={cn("flex min-w-0 flex-col gap-1.5", className)} data-testid="item-orders">
			<div className="flex items-center gap-2">
				<span className="text-label font-medium">Orders</span>
				{summary && (
					<span className="text-meta text-muted-foreground tabular-nums" data-testid="orders-summary">
						{summary}
					</span>
				)}
				<Link
					href={`/orders?${new URLSearchParams({ add: `${app}:${itemId}` })}` as Route}
					className="text-meta text-brand-ink ml-auto inline-flex items-center gap-0.5 rounded-md outline-none hover:underline focus-visible:shadow-[var(--focus-ring)]"
				>
					<Plus className="size-3.5" /> Add an order
				</Link>
			</div>
			{orders.length === 0 ? (
				<p className="text-meta text-muted-foreground">No orders yet.</p>
			) : (
				<ul className="flex min-w-0 flex-col gap-1">
					{orders.map((o, i) => {
						const key = orderKey(o) ?? (o.id ? `line~${app}~${o.id}` : null);
						const price = o.unitPriceCents == null ? null : o.unitPriceCents === 0 ? "Included" : money(o.unitPriceCents * o.quantity, o.currency);
						const body = (
							<>
								<span className="text-label min-w-0 truncate font-medium">{o.retailer}</span>
								<span className="text-meta text-muted-foreground min-w-0 flex-1 truncate">
									{[o.orderedAt ? format(o.orderedAt, "MMM d, yyyy") : null, packLabel(o) === "1" ? null : packLabel(o)].filter(Boolean).join(" · ")}
								</span>
								<span className="text-label shrink-0 tabular-nums">{price ?? "No price"}</span>
								{key && <ArrowUpRight className="text-muted-foreground size-3.5 shrink-0" />}
							</>
						);
						return (
							<li key={i}>
								{key ? (
									<Link
										href={orderHref(key)}
										aria-label={`${o.retailer} order${o.orderedAt ? `, ${format(o.orderedAt, "MMM d, yyyy")}` : ""}, open in Orders`}
										className="bg-muted/40 hover:bg-muted flex min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 outline-none transition-colors focus-visible:shadow-[var(--focus-ring)]"
									>
										{body}
									</Link>
								) : (
									<div className="bg-muted/40 flex min-w-0 items-center gap-2 rounded-lg px-2.5 py-2">{body}</div>
								)}
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}
