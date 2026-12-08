import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { getQueryClient } from "@/lib/query-client";

import { getAllGear } from "./_data/fetchers";
import { gearQueryOptions } from "./_data/queries";
import { GearHeader } from "./gear-header";

export default function GearPage() {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<GearData />
			</div>
		</div>
	);
}

/** The header paints at once; the list streams in behind its own Suspense boundary. */
function GearData() {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({ queryKey: gearQueryOptions.queryKey, queryFn: getAllGear });
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<GearHeader />
		</HydrationBoundary>
	);
}
