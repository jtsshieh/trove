import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { PageTitle } from "@/components/app-shell/header-slots";
import { getQueryClient } from "@/lib/query-client";

import { getOrders } from "../_data/fetchers";
import { ordersQueryOptions } from "../_data/queries";
import { PricesContent } from "../_components/prices-view";

/** Price history reads the same orders as the Orders tab. */
export default function PricesPage() {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({ queryKey: ordersQueryOptions.queryKey, queryFn: getOrders });
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<PageTitle>Prices</PageTitle>
			<PricesContent />
		</HydrationBoundary>
	);
}
