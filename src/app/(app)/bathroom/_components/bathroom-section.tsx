import { HeaderActions, PageTitle } from "@/components/app-shell/header-slots";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { getQueryClient } from "@/lib/query-client";

import { getAllBathroomProducts, getAllBathroomTypes } from "../_data/fetchers";
import { bathroomProductsQueryOptions, bathroomTypesQueryOptions } from "../_data/queries";

/**
 * The server shell of the bathroom catalog. Paints the header instantly and fires
 * the catalog and types prefetches WITHOUT awaiting, so the content streams in via
 * its own client Suspense boundary.
 */
export function BathroomSection({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({
		queryKey: bathroomProductsQueryOptions.queryKey,
		queryFn: getAllBathroomProducts,
	});
	void queryClient.prefetchQuery({
		queryKey: bathroomTypesQueryOptions.queryKey,
		queryFn: getAllBathroomTypes,
	});

	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<PageTitle>{title}</PageTitle>
				{actions && <HeaderActions>{actions}</HeaderActions>}
				<HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
			</div>
		</div>
	);
}
