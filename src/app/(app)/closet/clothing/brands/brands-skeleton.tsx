import { Skeleton } from "@/components/ui/skeleton";

export function BrandsSkeleton() {
	return (
		<div className="flex w-full max-w-xl flex-col gap-4">
			<Skeleton className="h-10 w-full rounded-xl" />
			<div className="card-surface flex flex-col gap-3 rounded-xl p-4">
				{Array.from({ length: 6 }).map((_, i) => (
					<Skeleton key={i} className="h-5 w-full" />
				))}
			</div>
		</div>
	);
}
