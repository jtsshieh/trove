import { Skeleton } from "@/components/ui/skeleton";

import { TileList, TileSkeleton } from "@/components/tile";

export function WardrobeSkeleton() {
	return (
		<div className="flex flex-1 flex-col gap-8">
			{[4, 3].map((count, i) => (
				<div key={i} className="flex flex-col gap-3">
					<Skeleton className="h-5 w-28" />
					<TileList columns>
						{Array.from({ length: count }).map((_, j) => (
							<TileSkeleton key={j} />
						))}
					</TileList>
				</div>
			))}
		</div>
	);
}
