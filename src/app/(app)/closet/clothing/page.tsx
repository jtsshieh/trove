import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { Suspense } from "react";

import { getQueryClient } from "@/lib/query-client";

import { getAllBrands } from "./brands/_data/fetchers";
import { getAllClothingTypesWithClothes } from "./_data/fetchers";
import { brandsQueryOptions, clothingTypesQueryOptions } from "./_data/queries";
import { ClothesHeader } from "./_components/clothes-header";
import { WardrobeSkeleton } from "./_components/wardrobe-skeleton";
import { WardrobeContent } from "./page-wrapper";

export default function WardrobePage() {
	return (
		<Suspense fallback={<WardrobeSkeleton />}>
			<WardrobeData />
		</Suspense>
	);
}

/**
 * Streams the clothes grid: the frame (switcher + header) paints immediately while
 * this prefetches brands + types into the query cache with the direct DB loaders,
 * then hands the dehydrated cache to the client.
 */
async function WardrobeData() {
	const queryClient = getQueryClient();
	await Promise.all([
		queryClient.prefetchQuery({
			queryKey: brandsQueryOptions.queryKey,
			queryFn: getAllBrands,
		}),
		queryClient.prefetchQuery({
			queryKey: clothingTypesQueryOptions.queryKey,
			queryFn: getAllClothingTypesWithClothes,
		}),
	]);

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<ClothesHeader />
			<WardrobeContent />
		</HydrationBoundary>
	);
}
