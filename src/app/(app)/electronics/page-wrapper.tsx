"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";

import { ElectronicKind } from "@/generated/prisma/enums";

import { Skeleton } from "@/components/ui/skeleton";

import { electronicsQueryOptions } from "./_data/queries";
import { ElectronicsList } from "./electronics-list";

export function ElectronicsListContent() {
	return (
		<Suspense fallback={<ElectronicsListSkeleton />}>
			<ElectronicsListData />
		</Suspense>
	);
}

function ElectronicsListData() {
	const { data: electronics } = useSuspenseQuery(electronicsQueryOptions);
	return <ElectronicsList electronics={electronics} />;
}

function ElectronicsListSkeleton() {
	return (
		<div className="flex flex-col gap-8">
			{Object.values(ElectronicKind).map((kind) => (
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
