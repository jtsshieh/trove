import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { getQueryClient } from "@/lib/query-client";

import { getAllGear } from "./_data/fetchers";
import { gearQueryOptions } from "./_data/queries";
import { GearHeader } from "./gear-header";
import type { GearTabSlug } from "./kinds";

/** One of Gear's tabs: the header and its list of kinds. */
export function GearTabPage({ tab }: { tab: GearTabSlug }) {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<GearData tab={tab} />
			</div>
		</div>
	);
}

/** The header paints at once; the list streams in behind its own Suspense boundary. */
function GearData({ tab }: { tab: GearTabSlug }) {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({ queryKey: gearQueryOptions.queryKey, queryFn: getAllGear });
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<GearHeader tab={tab} />
		</HydrationBoundary>
	);
}
