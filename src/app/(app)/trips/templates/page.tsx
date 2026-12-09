import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { HeaderActions, PageTitle } from "@/components/app-shell/header-slots";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUserSafe, isAdmin } from "@/lib/auth";
import { getQueryClient } from "@/lib/query-client";

import { TRIP_PLANNER_SECTIONS } from "../trip-planner-sections";
import { getTemplatesPageData } from "./_data/fetchers";
import { templatesQueryOptions } from "./_data/queries";
import { TemplatesContent } from "./page-wrapper";
import { NewTemplateButton } from "./templates-board";

/** Laid out like Outfits: New template in the header, a grid of template cards below. */
export default async function TemplatesPage() {
	const user = await getCurrentUserSafe();
	return (
		<AppShell appId="trips" tone="planner" username={user.username} isAdmin={isAdmin(user)} sections={TRIP_PLANNER_SECTIONS}>
			<div className="flex w-full flex-1 justify-center">
				<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
					<PageTitle>Templates</PageTitle>
					<Suspense fallback={<TemplatesSkeleton />}>
						<TemplatesData />
					</Suspense>
				</div>
			</div>
		</AppShell>
	);
}

/** Streams groups + catalog into the cache, then the board. */
async function TemplatesData() {
	const queryClient = getQueryClient();
	const data = await getTemplatesPageData();
	queryClient.setQueryData(templatesQueryOptions.queryKey, data);

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<TemplatesContent />
		</HydrationBoundary>
	);
}

/** The header button holds its place (disabled) while the board streams. */
function TemplatesSkeleton() {
	return (
		<>
			<HeaderActions>
				<NewTemplateButton />
			</HeaderActions>
			<div className="grid grid-cols-[repeat(auto-fill,minmax(min(170px,calc(50%-6px)),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
				{Array.from({ length: 6 }).map((_, i) => (
					<Skeleton key={i} className="aspect-[4/5] w-full rounded-xl" />
				))}
			</div>
		</>
	);
}
