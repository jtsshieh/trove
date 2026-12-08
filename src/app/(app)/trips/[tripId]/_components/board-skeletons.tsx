import { Skeleton } from "@/components/ui/skeleton";

/**
 * Content-only board skeletons. The static <TripPageHeader> always paints from the
 * page itself; these fill only the parts that stream (the header's action row and
 * the board body), shaped like the boards they stand in for so nothing jumps when
 * the data lands.
 */

/** A button-row placeholder for the streamed header actions. */
export function HeaderActionsSkeleton() {
	return (
		<>
			<Skeleton className="h-8 w-9 rounded-lg" />
			<Skeleton className="h-8 w-28 rounded-lg" />
		</>
	);
}

/** A card surface with a glyph + heading row and a few item rows. */
function CardSkeleton({ rows = 2 }: { rows?: number }) {
	return (
		<div className="card-surface flex flex-col gap-2 rounded-2xl p-3">
			<div className="flex items-center gap-2.5 pb-1">
				<Skeleton className="size-9 rounded-lg" />
				<Skeleton className="h-4 w-28" />
			</div>
			{Array.from({ length: rows }).map((_, i) => (
				<Skeleton key={i} className="h-11 w-full rounded-xl" />
			))}
		</div>
	);
}

/** The clothing board: a column of day rows beside the closet panel. */
export function DayCardListSkeleton({ count = 4 }: { count?: number }) {
	return (
		<div className="flex flex-col gap-4 md:flex-row md:items-start md:gap-6">
			<div className="flex min-w-0 flex-1 flex-col gap-2.5">
				{Array.from({ length: count }).map((_, i) => (
					<div key={i} className="card-surface flex flex-col gap-2 rounded-2xl p-3 md:flex-row md:items-center md:gap-4">
						<Skeleton className="h-4 w-20" />
						<div className="flex flex-1 gap-2">
							{Array.from({ length: 3 }).map((_, j) => (
								<Skeleton key={j} className="h-10 w-28 rounded-xl" />
							))}
						</div>
					</div>
				))}
			</div>
			<Skeleton className="h-72 w-full rounded-2xl max-md:order-first md:w-72 lg:w-80" />
		</div>
	);
}

/** The essentials board: one lane per app. */
export function EssentialsBoardSkeleton() {
	return (
		<div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start 2xl:grid-cols-4">
			{Array.from({ length: 4 }).map((_, i) => (
				<CardSkeleton key={i} />
			))}
		</div>
	);
}

/** The Pack-mode checklists: a two-column grid of pack cards. */
export function BoardGridSkeleton({ count = 4 }: { count?: number }) {
	return (
		<div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
			{Array.from({ length: count }).map((_, i) => (
				<CardSkeleton key={i} rows={3} />
			))}
		</div>
	);
}

/** The containers and luggage boards: an Unassigned rail beside a heading and a grid of cards. */
export function RailBoardSkeleton() {
	return (
		<div className="grid grid-cols-1 gap-4 lg:grid-cols-[20rem_1fr] lg:items-start lg:gap-6">
			<CardSkeleton rows={4} />
			<div className="flex flex-col gap-3">
				<div className="flex items-center justify-between gap-3 px-0.5 py-1">
					<Skeleton className="h-4 w-36" />
					<Skeleton className="h-1.5 w-32 rounded-full sm:w-40" />
				</div>
				<div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
					{Array.from({ length: 2 }).map((_, i) => (
						<CardSkeleton key={i} rows={1} />
					))}
				</div>
			</div>
		</div>
	);
}
