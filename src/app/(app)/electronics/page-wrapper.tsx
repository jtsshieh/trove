"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";

import { ElectronicKind } from "@/generated/prisma/enums";

import { Skeleton } from "@/components/ui/skeleton";

import { electronicsQueryOptions } from "./_data/queries";
import { ElectronicsList } from "./electronics-list";
import { electronicsTab, isPart, type ElectronicsTabSlug } from "./kinds";

/** One tab's list: the kinds it covers. Parts never list on their own; they open from their device. */
export function ElectronicsListContent({ tab }: { tab: ElectronicsTabSlug }) {
	return (
		<Suspense fallback={<ElectronicsListSkeleton />}>
			<ElectronicsListData tab={tab} />
		</Suspense>
	);
}

function ElectronicsListData({ tab: slug }: { tab: ElectronicsTabSlug }) {
	const { data: all } = useSuspenseQuery(electronicsQueryOptions);
	const tab = electronicsTab(slug);
	const kinds: readonly string[] = tab.kinds;
	const electronics = all.filter((e) => kinds.includes(e.kind));
	const parts = all.filter((e) => isPart(e.kind));
	return <ElectronicsList electronics={electronics} tab={tab} parts={parts} />;
}

function ElectronicsListSkeleton() {
	return (
		<div className="flex flex-col gap-8">
			{Object.values(ElectronicKind)
				.slice(0, 3)
				.map((kind) => (
					<div key={kind}>
						<Skeleton className="mb-3 h-5 w-32" />
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
							{Array.from({ length: 4 }).map((_, i) => (
								<Skeleton key={i} className="h-20 w-full rounded-[16px]" />
							))}
						</div>
					</div>
				))}
		</div>
	);
}
