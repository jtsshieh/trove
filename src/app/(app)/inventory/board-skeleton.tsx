import { Skeleton } from "@/components/ui/skeleton";

/** The board's shape while it loads: the place list, a heading, and a few rows. */
export function BoardSkeleton() {
	return (
		<div aria-hidden className="flex flex-col gap-5 lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-10">
			<div className="hidden flex-col gap-1.5 lg:flex">
				{Array.from({ length: 5 }).map((_, i) => (
					<Skeleton key={i} className="h-9 w-full rounded-[10px]" />
				))}
			</div>
			<Skeleton className="h-8 w-full rounded-full lg:hidden" />
			<div className="flex flex-col gap-4">
				<Skeleton className="h-10 w-48" />
				<Skeleton className="h-9 w-full max-w-sm" />
				<div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-2">
					{Array.from({ length: 12 }).map((_, i) => (
						<Skeleton key={i} className="h-14 w-full rounded-xl" />
					))}
				</div>
			</div>
		</div>
	);
}
