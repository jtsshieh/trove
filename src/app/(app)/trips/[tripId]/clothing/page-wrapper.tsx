"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, List as ListIcon, Shirt } from "lucide-react";

import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { TileStyleToggle } from "@/components/tile-style";
import { ProvisionView } from "@/generated/prisma/enums";

import { useClothingBoardControls } from "./board-controls";
import { ClothingBoard } from "./clothing-board";
import { clothingBoardQueryOptions } from "./_data/queries";

/**
 * The clothing board header actions: the closet toggle, list/calendar, and the
 * Cards/Rows tile style. They drive the same view-level state the board reads
 * (via ClothingBoardControlsProvider).
 */
export function ClothingBoardActions() {
	const { view, changeView, closetOpen, toggleCloset } = useClothingBoardControls();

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
			<TileStyleToggle />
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
