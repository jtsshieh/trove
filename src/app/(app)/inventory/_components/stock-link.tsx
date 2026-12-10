"use client";

import { ArrowUpRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { UNPLACED } from "@/lib/domains/supplies/schemas";
import { cn } from "@/lib/utils";
import { LINKED_ITEM_PARAM } from "@/lib/use-linked-item";

import type { BathroomProductWithVariants } from "@/app/(app)/bathroom/_data/api";

/** A small link from a supply's edit dialog to where its stock is managed in Inventory. */
export function StockLink({ product, className }: { product: BathroomProductWithVariants; className?: string }) {
	const stock = stockLink(product);
	return (
		<Link href={stock.href} className={cn("text-meta text-brand-ink inline-flex items-center gap-0.5 font-medium hover:underline", className)}>
			{stock.label}
			<ArrowUpRight className="size-3" />
		</Link>
	);
}

/**
 * Where a supply's stock is managed: towels and linens on Laundry; a used-up one
 * on the Board, ringed at the first place it's kept (as Find links it), else Stock.
 */
function stockLink(product: BathroomProductWithVariants): { href: Route; label: string } {
	if (product.nature === "Launderable") return { href: "/inventory/laundry", label: "Inventory › Laundry" };
	const place = product.variants.flatMap((v) => Object.entries(v.stock.byPlace)).find(([id, s]) => id !== UNPLACED && s.open + s.inStock > 0)?.[0];
	if (!place) return { href: "/inventory/stock", label: "Inventory › Stock" };
	return { href: `/inventory?${new URLSearchParams({ place, [LINKED_ITEM_PARAM]: product.id })}` as Route, label: "Inventory › Board" };
}
