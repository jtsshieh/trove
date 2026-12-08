import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<Skeleton className="h-64 w-full max-w-3xl rounded-[16px]" />
			</div>
		</div>
	);
}
