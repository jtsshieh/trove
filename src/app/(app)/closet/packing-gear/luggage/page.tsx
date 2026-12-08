import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { Suspense } from "react";

import { HeaderActions } from "@/components/app-shell/header-slots";
import { Skeleton } from "@/components/ui/skeleton";

import { GEAR_GRID } from "../_components/gear-grid";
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
			<HeaderActions>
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
		<div className={GEAR_GRID}>
			{Array.from({ length: 5 }).map((_, i) => (
				<Skeleton key={i} className="aspect-[1/1.25] w-full rounded-xl" />
			))}
		</div>
	);
}
