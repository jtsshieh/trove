import { HistorySkeleton } from "./history-list";

export default function Loading() {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="w-full max-w-screen-2xl">
				<HistorySkeleton />
			</div>
		</div>
	);
}
