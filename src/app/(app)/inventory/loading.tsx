import { BoardSkeleton } from "./board-skeleton";

export default function Loading() {
	return (
		<div className="flex w-full flex-1 justify-center">
			<div className="flex w-full max-w-screen-2xl flex-1 flex-col">
				<BoardSkeleton />
			</div>
		</div>
	);
}
