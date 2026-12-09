"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import { bathroomProductsQueryOptions, bathroomTypesQueryOptions } from "./_data/queries";
import { BathroomCatalogList } from "./bathroom-catalog-list";
import type { BathroomTab } from "./categories";

export function BathroomCatalogContent({ tab }: { tab: BathroomTab }) {
	return (
		<Suspense fallback={<BathroomGridSkeleton />}>
			<BathroomCatalogData tab={tab} />
		</Suspense>
	);
}

function BathroomCatalogData({ tab }: { tab: BathroomTab }) {
	const { data: products } = useSuspenseQuery(bathroomProductsQueryOptions);
	// The types say which tab each product is on.
	const { data: types } = useSuspenseQuery(bathroomTypesQueryOptions);
	return <BathroomCatalogList products={products} types={types} tab={tab} />;
}

function BathroomGridSkeleton() {
	return (
		<div className="flex flex-col gap-8">
			{Array.from({ length: 2 }).map((_, group) => (
				<div key={group}>
					<Skeleton className="mb-3 h-5 w-32" />
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{Array.from({ length: 4 }).map((_, i) => (
							<Skeleton key={i} className="h-28 w-full rounded-[16px]" />
						))}
					</div>
				</div>
			))}
		</div>
	);
}
