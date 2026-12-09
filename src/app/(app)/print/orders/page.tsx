import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import type { Metadata } from "next";

import { getOrders } from "@/app/(app)/orders/_data/fetchers";
import { ordersQueryOptions } from "@/app/(app)/orders/_data/queries";
import { ReportPrint } from "@/app/(app)/orders/_components/report-print";
import { VolumeUnitProvider } from "@/components/volume-unit";
import { getUserSettings } from "@/lib/auth";
import { getQueryClient } from "@/lib/query-client";

export const metadata: Metadata = { title: "Orders report · Trove" };

/**
 * The Orders report on a page of its own, outside the app shell, so the whole
 * thing, ledger and all, flows onto paper instead of scrolling inside a pane.
 */
export default async function PrintOrdersReportPage() {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({ queryKey: ordersQueryOptions.queryKey, queryFn: getOrders });
	const settings = await getUserSettings();
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<VolumeUnitProvider initial={settings.volumeUnit}>
				<main className="min-h-screen bg-white print:min-h-0">
					<ReportPrint />
				</main>
			</VolumeUnitProvider>
		</HydrationBoundary>
	);
}
