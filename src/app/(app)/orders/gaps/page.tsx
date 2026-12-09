import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { PageTitle } from "@/components/app-shell/header-slots";
import { getQueryClient } from "@/lib/query-client";

import { getOrderGaps } from "../_data/fetchers";
import { orderGapsQueryOptions } from "../_data/queries";
import { GapsContent } from "../_components/gaps-view";

export default function GapsPage() {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({ queryKey: orderGapsQueryOptions.queryKey, queryFn: getOrderGaps });
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<PageTitle>Items without an order</PageTitle>
			<GapsContent />
		</HydrationBoundary>
	);
}
