"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { orderHref } from "@/lib/orders";

import { ordersQueryOptions } from "../_data/queries";
import { formatDay } from "./lines";

/** The orders a bathroom product's batches came from, each linked to the order in Orders. */
export function ProductOrders({ productId }: { productId: string }) {
	const { data } = useQuery(ordersQueryOptions);
	const orders = (data ?? []).filter((o) => o.lines.some((l) => l.app === "bathroom" && l.item.product.id === productId));
	if (!orders.length) return null;
	return (
		<div className="flex flex-col gap-1.5" data-testid="product-orders">
			<span className="text-label font-medium">Orders</span>
			<ul className="flex flex-wrap gap-1.5">
				{orders.map((o) => (
					<li key={o.key}>
						<Link
							href={orderHref(o.key)}
							className="text-meta bg-muted/60 hover:bg-muted inline-flex h-7 items-center gap-1 rounded-full pr-2 pl-3 outline-none transition-colors focus-visible:shadow-[var(--focus-ring)]"
						>
							{o.retailer}
							{o.date && <span className="text-muted-foreground">· {formatDay(o.date)}</span>}
							<ArrowUpRight className="text-muted-foreground size-3.5" />
						</Link>
					</li>
				))}
			</ul>
		</div>
	);
}
