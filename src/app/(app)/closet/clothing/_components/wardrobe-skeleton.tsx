import { Skeleton } from "@/components/ui/skeleton";

import { WARDROBE_GRID } from "./wardrobe-grid";

export function WardrobeSkeleton() {
	return (
		<div className="flex flex-1 flex-col gap-8">
			{[4, 3].map((count, i) => (
				<div key={i} className="flex flex-col gap-3">
					<Skeleton className="h-5 w-28" />
					<div className={WARDROBE_GRID}>
						{Array.from({ length: count }).map((_, j) => (
							<Skeleton key={j} className="aspect-[1/1.2] w-full rounded-xl" />
						))}
					</div>
				</div>
			))}
		</div>
	);
}
