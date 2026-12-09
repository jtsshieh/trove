"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";

import { bathroomProductsQueryOptions } from "@/app/(app)/bathroom/_data/queries";

import { RowsSkeleton } from "../_components/rows-skeleton";
import { StockList } from "./stock-list";

export function StockContent() {
	return (
		<Suspense fallback={<RowsSkeleton />}>
			<StockData />
		</Suspense>
	);
}

/** Consumables you still have; an archived one is no longer bought, so it leaves the list. */
function StockData() {
	const { data: products } = useSuspenseQuery(bathroomProductsQueryOptions);
	return <StockList products={products.filter((p) => p.nature === "Consumable" && !p.archivedAt)} />;
}
