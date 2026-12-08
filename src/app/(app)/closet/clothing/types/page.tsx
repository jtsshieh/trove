import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { Suspense } from "react";

import { DEFAULT_CLOTHING_TYPES } from "@/lib/clothing-types-catalog";
import { getQueryClient } from "@/lib/query-client";

import { getAllClothingTypesWithClothes } from "../_data/fetchers";
import { clothingTypesQueryOptions } from "../_data/queries";
import { TypesEditor } from "./types-editor";
import { TypesSkeleton } from "./types-skeleton";

export default function TypesPage() {
	return (
		<Suspense fallback={<TypesSkeleton />}>
			<TypesData />
		</Suspense>
	);
}

async function TypesData() {
	const queryClient = getQueryClient();
	await queryClient.prefetchQuery({ queryKey: clothingTypesQueryOptions.queryKey, queryFn: getAllClothingTypesWithClothes });
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<TypesEditor catalog={DEFAULT_CLOTHING_TYPES} />
		</HydrationBoundary>
	);
}
