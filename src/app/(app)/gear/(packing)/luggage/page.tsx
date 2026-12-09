import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { Suspense } from "react";

import { HeaderActions, PageTitle } from "@/components/app-shell/header-slots";
import { TileStyleToggle } from "@/components/tile-style";
import { TileList, TileSkeleton } from "@/components/tile";

import { getQueryClient } from "@/lib/query-client";

import { getAllLuggage } from "./_data/fetchers";
import { luggageQueryOptions } from "./_data/queries";
import { LuggageBulkAddDialog } from "./luggage-bulk-add-dialog";
import { LuggageGrid } from "./page-wrapper";
import { CreateLuggageDialog } from "./luggage-dialogs";

/** Add buttons live in the header; only the grid streams. */
export default function LuggagePage() {
	return (
		<>
			<PageTitle>Luggage</PageTitle>
			<HeaderActions>
				<TileStyleToggle />
				<LuggageBulkAddDialog />
				<CreateLuggageDialog />
			</HeaderActions>
			<Suspense fallback={<LuggageGridSkeleton />}>
				<LuggageData />
			</Suspense>
		</>
	);
}

/** Streams the luggage grid; seeds the cache with the direct DB loader. */
async function LuggageData() {
	const queryClient = getQueryClient();
	await queryClient.prefetchQuery({
		queryKey: luggageQueryOptions.queryKey,
		queryFn: getAllLuggage,
	});

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<LuggageGrid />
		</HydrationBoundary>
	);
}

function LuggageGridSkeleton() {
	return (
		<TileList columns>
			{Array.from({ length: 5 }).map((_, i) => (
				<TileSkeleton key={i} />
			))}
		</TileList>
	);
}
