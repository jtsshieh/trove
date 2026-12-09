import { HydrationBoundary, dehydrate, type QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { PageTitle } from "@/components/app-shell/header-slots";
import { getQueryClient } from "@/lib/query-client";

/**
 * The server shell of an Inventory tab. The title paints at once; `prefetch` fires
 * the tab's reads WITHOUT awaiting, so its content streams in behind its own
 * client Suspense boundary.
 */
export function InventoryPage({ title, prefetch, children }: { title: string; prefetch: (queryClient: QueryClient) => void; children: ReactNode }) {
	const queryClient = getQueryClient();
	prefetch(queryClient);
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<PageTitle>{title}</PageTitle>
				<HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
			</div>
		</div>
	);
}
