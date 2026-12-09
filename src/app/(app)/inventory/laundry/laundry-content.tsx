"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";

import { bathroomProductsQueryOptions } from "@/app/(app)/bathroom/_data/queries";

import { RowsSkeleton } from "../_components/rows-skeleton";
import { LaundryList } from "./laundry-list";

export function LaundryContent() {
	return (
		<Suspense fallback={<RowsSkeleton />}>
			<LaundryData />
		</Suspense>
	);
}

/** Archived launderables stay in, for the list's own filter, which hides them by default. */
function LaundryData() {
	const { data: products } = useSuspenseQuery(bathroomProductsQueryOptions);
	return <LaundryList products={products.filter((p) => p.nature === "Launderable")} />;
}
