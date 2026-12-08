import { Skeleton } from "@/components/ui/skeleton";

export function TypesSkeleton() {
	return (
		<div className="flex w-full max-w-3xl flex-col gap-6">
			<Skeleton className="h-10 w-full max-w-xl rounded-xl" />
			{[7, 5, 6].map((n, i) => (
				<div key={i} className="flex flex-col gap-2.5">
					<Skeleton className="h-4 w-20" />
					<div className="flex flex-wrap gap-2">
						{Array.from({ length: n }).map((_, j) => (
							<Skeleton key={j} className="h-8 w-24 rounded-full" />
						))}
					</div>
				</div>
			))}
		</div>
	);
}
