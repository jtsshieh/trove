import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="grid w-full max-w-screen-2xl grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
				{Array.from({ length: 3 }).map((_, i) => (
					<Skeleton key={i} className="h-36 w-full rounded-[16px]" />
				))}
			</div>
		</div>
	);
}
