import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { PageTitle } from "@/components/app-shell/header-slots";
import { getQueryClient } from "@/lib/query-client";

import { getOrders } from "../_data/fetchers";
import { ordersQueryOptions } from "../_data/queries";
import { ReportContent } from "../_components/report-view";

/** A report adds up the same orders as the Orders tab. */
export default function ReportPage() {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({ queryKey: ordersQueryOptions.queryKey, queryFn: getOrders });
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<PageTitle>Report</PageTitle>
			<ReportContent />
		</HydrationBoundary>
	);
}
