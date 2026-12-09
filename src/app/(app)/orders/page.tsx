import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { PageTitle } from "@/components/app-shell/header-slots";
import { getQueryClient } from "@/lib/query-client";

import { getOrders } from "./_data/fetchers";
import { ordersQueryOptions } from "./_data/queries";
import { OrdersContent } from "./_components/orders-view";

/** The header paints at once; the orders stream in behind their own Suspense boundary. */
export default function OrdersPage() {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({ queryKey: ordersQueryOptions.queryKey, queryFn: getOrders });
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<PageTitle>Orders</PageTitle>
			<OrdersContent />
		</HydrationBoundary>
	);
}
