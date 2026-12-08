"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, LayoutGrid, List as ListIcon, Rows3, Shirt, SlidersHorizontal } from "lucide-react";

import { DisplayToggle } from "@/components/display-mode";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PieceSize, ProvisionView } from "@/generated/prisma/enums";

import { useClothingBoardControls } from "./board-controls";
import { ClothingBoard } from "./clothing-board";
import { clothingBoardQueryOptions } from "./_data/queries";

/**
 * The clothing board header actions: the closet toggle, list/calendar, and a View
 * popover holding the rarer piece-size and text/picture settings. They drive the
 * same view-level state the board reads (via ClothingBoardControlsProvider).
 */
export function ClothingBoardActions() {
	const { view, changeView, pieceSize, changePieceSize, closetOpen, toggleCloset } = useClothingBoardControls();

	return (
		<>
			<Button variant={closetOpen ? "brand" : "outline"} size="sm" onClick={toggleCloset} aria-pressed={closetOpen}>
				<Shirt />
				Closet
			</Button>
			<Segmented
				value={view}
				onValueChange={changeView}
				options={[
					{ value: ProvisionView.List, icon: <ListIcon />, title: "List" },
					{ value: ProvisionView.Calendar, icon: <CalendarDays />, title: "Calendar" },
				]}
			/>
			<Popover>
				<PopoverTrigger render={<Button variant="outline" size="icon-sm" aria-label="View options" title="View options" />}>
					<SlidersHorizontal />
				</PopoverTrigger>
				<PopoverContent align="end" className="w-auto gap-3 p-3">
					<div className="flex items-center justify-between gap-6">
						<span className="text-label text-muted-foreground">Pieces</span>
						<Segmented
							value={pieceSize}
							onValueChange={changePieceSize}
							options={[
								{ value: PieceSize.Compact, icon: <Rows3 />, title: "Compact pieces" },
								{ value: PieceSize.Large, icon: <LayoutGrid />, title: "Large pieces" },
							]}
						/>
					</div>
					<div className="flex items-center justify-between gap-6">
						<span className="text-label text-muted-foreground">Show</span>
						<DisplayToggle />
					</div>
				</PopoverContent>
			</Popover>
		</>
	);
}

/**
 * Reads the dehydrated board cache (provisions, outfits, notes, closet, brings,
 * templates) and feeds the board island. Board mutations invalidate this query so
 * the whole board re-derives from one refetch — no prop-drilled server snapshot.
 */
export function ClothingBoardContent({ tripId }: { tripId: string }) {
	const { data } = useSuspenseQuery(clothingBoardQueryOptions(tripId));
	const { board, closet, outfits } = data;

	return <ClothingBoard trip={{ id: board.id, start: board.start, end: board.end }} board={board} closet={closet} outfits={outfits} />;
}
