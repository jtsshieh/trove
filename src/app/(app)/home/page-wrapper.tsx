"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import { furnitureQueryOptions } from "./_data/queries";
import { FurnitureList } from "./furniture-list";
import { homeTab, type HomeTabSlug } from "./kinds";

export function FurnitureListContent({ tab }: { tab: HomeTabSlug }) {
	return (
		<Suspense fallback={<FurnitureListSkeleton />}>
			<FurnitureListData tab={tab} />
		</Suspense>
	);
}

function FurnitureListData({ tab }: { tab: HomeTabSlug }) {
	const { data: furniture } = useSuspenseQuery(furnitureQueryOptions);
	return <FurnitureList furniture={furniture} tab={homeTab(tab)} />;
}

function FurnitureListSkeleton() {
	return (
		<div className="flex flex-col gap-8">
			<div>
				<Skeleton className="mb-3 h-5 w-32" />
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
					{Array.from({ length: 4 }).map((_, i) => (
						<Skeleton key={i} className="h-20 w-full rounded-[16px]" />
					))}
				</div>
			</div>
		</div>
	);
}
