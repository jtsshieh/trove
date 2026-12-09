import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { getAllBathroomProducts } from "@/app/(app)/bathroom/_data/fetchers";
import { bathroomProductsQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { getCurrentUserSafe } from "@/lib/auth";
import { getBoard } from "@/lib/domains/places/holdings";
import { boardKeys } from "@/lib/places-board-keys";
import { getQueryClient } from "@/lib/query-client";

import { PlacesHeader } from "./places-header";

export default function PlacesPage() {
	return (
		<div className="flex w-full flex-1 justify-center lg:min-h-0">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col lg:min-h-0">
				<PlacesData />
			</div>
		</div>
	);
}

/** The title paints at once; the board streams in behind its own Suspense boundary. */
function PlacesData() {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({
		queryKey: boardKeys.board,
		queryFn: async () => getBoard((await getCurrentUserSafe()).id),
	});
	// Supplies sit on the board by place, from Bathroom's per-unit stock.
	void queryClient.prefetchQuery({ queryKey: bathroomProductsQueryOptions.queryKey, queryFn: getAllBathroomProducts });
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<PlacesHeader />
		</HydrationBoundary>
	);
}
