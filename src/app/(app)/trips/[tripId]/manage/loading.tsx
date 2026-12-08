import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
	return (
		<div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
			<Skeleton className="h-[26rem] w-full rounded-2xl" />
			<Skeleton className="h-24 w-full rounded-2xl" />
		</div>
	);
}
