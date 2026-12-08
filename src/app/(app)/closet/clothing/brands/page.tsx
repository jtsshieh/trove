import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { Suspense } from "react";

import { getQueryClient } from "@/lib/query-client";

import { getAllClothingTypesWithClothes } from "../_data/fetchers";
import { clothingTypesQueryOptions } from "../_data/queries";
import { getAllBrands } from "./_data/fetchers";
import { brandsQueryOptions } from "./_data/queries";
import { BrandsEditor } from "./brands-editor";
import { BrandsSkeleton } from "./brands-skeleton";

export default function BrandsPage() {
	return (
		<Suspense fallback={<BrandsSkeleton />}>
			<BrandsData />
		</Suspense>
	);
}

/** Brands plus the wardrobe (to count how many pieces use each brand). */
async function BrandsData() {
	const queryClient = getQueryClient();
	await Promise.all([
		queryClient.prefetchQuery({ queryKey: brandsQueryOptions.queryKey, queryFn: getAllBrands }),
		queryClient.prefetchQuery({ queryKey: clothingTypesQueryOptions.queryKey, queryFn: getAllClothingTypesWithClothes }),
	]);

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<BrandsEditor />
		</HydrationBoundary>
	);
}
