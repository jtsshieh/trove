import { Skeleton } from "@/components/ui/skeleton";

/** The Stock and Laundry tabs' cards while they load. */
export function RowsSkeleton() {
	return (
		<div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
			{Array.from({ length: 3 }).map((_, i) => (
				<Skeleton key={i} className="h-36 w-full rounded-[16px]" />
			))}
		</div>
	);
}
