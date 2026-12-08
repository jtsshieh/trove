import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { Suspense } from "react";

import { PageTitle } from "@/components/app-shell/header-slots";
import { Skeleton } from "@/components/ui/skeleton";
import { getQueryClient } from "@/lib/query-client";

import { getAllClothingTypesWithClothes } from "@/app/(app)/closet/clothing/_data/fetchers";
import { getAllTrips } from "@/app/(app)/trips/[tripId]/_data/fetchers";
import { getAllOutfits } from "./_data/fetchers";
import { OutfitActionsProvider } from "./outfit-actions-context";
import { outfitsQueryOptions } from "./_data/queries";
import { OutfitBuilder } from "./outfit-builder";
import { OutfitsHeader } from "./outfits-header";

/** The New outfit button paints immediately (it drives the builder through context); the grid streams. */
export default function OutfitsPage() {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<PageTitle>Outfits</PageTitle>
				<OutfitActionsProvider>
					<OutfitsHeader />
					<Suspense fallback={<OutfitsGridSkeleton />}>
						<OutfitsGrid />
					</Suspense>
				</OutfitActionsProvider>
			</div>
		</div>
	);
}

async function OutfitsGrid() {
	const queryClient = getQueryClient();
	// Fire the outfits prefetch WITHOUT awaiting: the pending query dehydrates and
	// OutfitBuilder's useSuspenseQuery resolves it on the client.
	void queryClient.prefetchQuery({
		queryKey: outfitsQueryOptions.queryKey,
		queryFn: getAllOutfits,
	});
	const [wardrobe, trips] = await Promise.all([getAllClothingTypesWithClothes(), getAllTrips()]);

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<OutfitBuilder wardrobe={wardrobe} trips={trips} />
		</HydrationBoundary>
	);
}

function OutfitsGridSkeleton() {
	return (
		<div className="grid grid-cols-[repeat(auto-fill,minmax(min(170px,calc(50%-6px)),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
			{Array.from({ length: 6 }).map((_, i) => (
				<Skeleton key={i} className="aspect-[4/5] w-full rounded-xl" />
			))}
		</div>
	);
}
