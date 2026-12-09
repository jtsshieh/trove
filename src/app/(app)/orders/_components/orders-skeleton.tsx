import { Skeleton } from "@/components/ui/skeleton";

/** The orders list's shape while it loads: the summary, then a year of rows. */
export function OrdersSkeleton() {
	return (
		<div className="flex flex-col gap-6">
			<Skeleton className="h-36 w-full rounded-[18px]" />
			<div className="flex flex-col gap-2">
				<Skeleton className="mb-1 h-5 w-24" />
				{Array.from({ length: 6 }).map((_, i) => (
					<Skeleton key={i} className="h-18 w-full rounded-[16px]" />
				))}
			</div>
		</div>
	);
}
