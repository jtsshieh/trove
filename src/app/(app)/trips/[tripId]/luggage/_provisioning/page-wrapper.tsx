"use client";

import { useSuspenseQuery } from "@tanstack/react-query";

import { TileStyleToggle } from "@/components/tile-style";

import { LuggageBoard } from "./luggage-board";
import { CreateSuitcaseDialog } from "./_components/create-suitcase-dialog";
import { luggageBoardQueryOptions } from "./_data/queries";

/**
 * The streamed header actions for the suitcases board — reads the dehydrated cache
 * for the available-suitcase catalog so the Add dialog can offer free units. Board
 * mutations invalidate this query so the dialog's list stays in sync.
 */
export function LuggageProvisioningActions({ tripId }: { tripId: string }) {
	const { data } = useSuspenseQuery(luggageBoardQueryOptions(tripId));
	const { board, luggage } = data;

	// Offer a suitcase while the user still has units of it free (owned quantity
	// minus how many are already on this trip). Each unit becomes its own card.
	// Archived suitcases (no longer owned) aren't offered; ones on the trip stay.
	const onTrip = new Map<string, number>();
	for (const lp of board.luggageProvisions) onTrip.set(lp.luggageId, (onTrip.get(lp.luggageId) ?? 0) + 1);
	const available = luggage
		.filter((l) => !l.archivedAt)
		.map((l) => ({ ...l, remaining: l.quantity - (onTrip.get(l.id) ?? 0) }))
		.filter((l) => l.remaining > 0);

	return (
		<>
			<TileStyleToggle />
			<CreateSuitcaseDialog tripId={tripId} luggage={available} />
		</>
	);
}

/** Reads the dehydrated board cache and feeds the board island; mutations invalidate it so the board re-derives from one refetch. */
export function LuggageProvisioningContent({ tripId }: { tripId: string }) {
	const { data } = useSuspenseQuery(luggageBoardQueryOptions(tripId));
	return <LuggageBoard tripId={tripId} board={data.board} />;
}
