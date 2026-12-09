import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { getQueryClient } from "@/lib/query-client";

import { getAllFurniture } from "./_data/fetchers";
import { furnitureQueryOptions } from "./_data/queries";
import { HomeHeader } from "./home-header";
import type { HomeTabSlug } from "./kinds";

/** One of Home's tabs: the header and its list of kinds. */
export function HomeTabPage({ tab }: { tab: HomeTabSlug }) {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<HomeData tab={tab} />
			</div>
		</div>
	);
}

/** The header paints at once; the list streams in behind its own Suspense boundary. */
function HomeData({ tab }: { tab: HomeTabSlug }) {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({ queryKey: furnitureQueryOptions.queryKey, queryFn: getAllFurniture });
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<HomeHeader tab={tab} />
		</HydrationBoundary>
	);
}
