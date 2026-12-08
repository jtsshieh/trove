import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col gap-8">
				{Array.from({ length: 2 }).map((_, group) => (
					<div key={group}>
						<Skeleton className="mb-3 h-5 w-32" />
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
							{Array.from({ length: 4 }).map((_, i) => (
								<Skeleton key={i} className="h-20 w-full rounded-[16px]" />
							))}
						</div>
					</div>
				))}
			</div>
		</div>
	);
}
