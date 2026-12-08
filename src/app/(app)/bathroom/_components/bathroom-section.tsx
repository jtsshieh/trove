import { HeaderActions, HeaderMeta, PageTitle } from "@/components/app-shell/header-slots";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { getQueryClient } from "@/lib/query-client";

import { getAllBathroomProducts, getAllBathroomTypes, getAllBathroomUnits } from "../_data/fetchers";
import { bathroomProductsQueryOptions, bathroomTypesQueryOptions, bathroomUnitsQueryOptions } from "../_data/queries";

/**
 * Shared server shell for each bathroom section page (Catalog / Consumables /
 * Appliances / Launderables — now top-bar tabs, one route each). Paints the header
 * instantly and fires the catalog/units/types prefetches WITHOUT awaiting, so each
 * section's content streams in via its own client Suspense boundary.
 */
export function BathroomSection({ title, subtitle, actions, children }: { title: string; subtitle: string; actions?: ReactNode; children: ReactNode }) {
	const queryClient = getQueryClient();
	void queryClient.prefetchQuery({
		queryKey: bathroomProductsQueryOptions.queryKey,
		queryFn: getAllBathroomProducts,
	});
	void queryClient.prefetchQuery({
		queryKey: bathroomUnitsQueryOptions.queryKey,
		queryFn: getAllBathroomUnits,
	});
	void queryClient.prefetchQuery({
		queryKey: bathroomTypesQueryOptions.queryKey,
		queryFn: getAllBathroomTypes,
	});

	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<PageTitle>{title}</PageTitle>
				<HeaderMeta>{subtitle}</HeaderMeta>
				{actions && <HeaderActions>{actions}</HeaderActions>}
				<HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
			</div>
		</div>
	);
}
