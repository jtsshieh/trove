"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import { gearQueryOptions } from "./_data/queries";
import { GearList } from "./gear-list";
import { gearTab, type GearTabSlug } from "./kinds";

export function GearListContent({ tab }: { tab: GearTabSlug }) {
	return (
		<Suspense fallback={<GearListSkeleton />}>
			<GearListData tab={tab} />
		</Suspense>
	);
}

function GearListData({ tab }: { tab: GearTabSlug }) {
	const { data: gear } = useSuspenseQuery(gearQueryOptions);
	return <GearList gear={gear} kinds={gearTab(tab).kinds} />;
}

function GearListSkeleton() {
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
