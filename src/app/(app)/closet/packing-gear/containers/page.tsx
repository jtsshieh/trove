import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { Suspense } from "react";

import { HeaderActions } from "@/components/app-shell/header-slots";
import { Skeleton } from "@/components/ui/skeleton";

import { GEAR_GRID } from "../_components/gear-grid";
import { getQueryClient } from "@/lib/query-client";

import { getAllContainers } from "./_data/fetchers";
import { containersQueryOptions } from "./_data/queries";
import { ContainerBulkAddDialog } from "./container-bulk-add-dialog";
import { CreateContainerDialog } from "./container-dialogs";
import { ContainerGrid } from "./page-wrapper";

/** Add buttons live in the header; only the grid streams. */
export default function ContainersPage() {
	return (
		<>
			<HeaderActions>
				<ContainerBulkAddDialog />
				<CreateContainerDialog />
			</HeaderActions>
			<Suspense fallback={<ContainerGridSkeleton />}>
				<ContainersData />
			</Suspense>
		</>
	);
}

/** Streams the containers grid; seeds the cache with the direct DB loader. */
async function ContainersData() {
	const queryClient = getQueryClient();
	await queryClient.prefetchQuery({
		queryKey: containersQueryOptions.queryKey,
		queryFn: getAllContainers,
	});

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<ContainerGrid />
		</HydrationBoundary>
	);
}

function ContainerGridSkeleton() {
	return (
		<div className={GEAR_GRID}>
			{Array.from({ length: 5 }).map((_, i) => (
				<Skeleton key={i} className="aspect-[1/1.25] w-full rounded-xl" />
			))}
		</div>
	);
}
