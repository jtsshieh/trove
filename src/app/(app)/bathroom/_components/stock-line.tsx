"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import type { BathroomProductWithVariants } from "../_data/api";
import { NATURE } from "./stock-ui";

/**
 * How much of a consumable or towel there is, read-only under its edit dialog's
 * title, like ItemPlaceLine for things kept by place. Buying, using up and washing
 * happen in Inventory, which this links to.
 */
export function StockLine({ product }: { product: BathroomProductWithVariants }) {
	if (product.nature === "Appliance") return null;
	const total = (key: "inStock" | "open" | "inUse" | "dirty", refills = false) =>
		product.variants.reduce((sum, v) => sum + (v.isRefill === refills ? v.stock[key] : 0), 0);
	const { icon: Icon, state } = NATURE[product.nature];
	const summary =
		product.nature === "Consumable"
			? [
					total("open") && `${total("open")} in use`,
					`${total("inStock")} stored`,
					total("inStock", true) && `${total("inStock", true)} ${total("inStock", true) === 1 ? "refill" : "refills"}`,
					total("inUse") && `${total("inUse")} on a trip`,
				]
					.filter(Boolean)
					.join(" · ")
			: [`${total("inStock")} clean`, total("inUse") && `${total("inUse")} in use`, `${total("dirty")} to wash`].filter(Boolean).join(" · ");

	return (
		<p className="text-meta text-muted-foreground flex items-center gap-1.5" data-testid="stock-line">
			<Icon className="size-3.5 shrink-0" />
			<span className="min-w-0 truncate tabular-nums">{summary}</span>
			<span aria-hidden>·</span>
			<Link href={state.href} className="text-brand-ink inline-flex shrink-0 items-center gap-0.5 font-medium hover:underline">
				Manage in Inventory
				<ArrowUpRight className="size-3" />
			</Link>
		</p>
	);
}
