"use client";

import { useSuspenseQuery } from "@tanstack/react-query";

import { TileStyleToggle } from "@/components/tile-style";

import { AddEssentials, AddGroup, EssentialsBoard } from "./essentials-board";
import { essentialsBoardQueryOptions } from "./_data/queries";

/**
 * The streamed header actions for the essentials board — the import-group /
 * add-essentials pickers (fed the item catalog + premade templates from the
 * dehydrated cache) and the display toggle. Board mutations invalidate this query so
 * the pickers stay in sync.
 */
export function EssentialsBoardActions({ tripId }: { tripId: string }) {
	const { data } = useSuspenseQuery(essentialsBoardQueryOptions(tripId));
	const { catalog, groups } = data;

	return (
		<div className="flex items-center gap-2">
			<AddGroup
				tripId={tripId}
				groups={groups.map((g) => ({
					id: g.id,
					name: g.name,
					itemCount: g.items.length,
				}))}
			/>
			<AddEssentials tripId={tripId} catalog={catalog} />
			<TileStyleToggle />
		</div>
	);
}

/**
 * Reads the dehydrated board cache (provisions, sub-groups, catalog, premade
 * templates) and feeds the board island. Board mutations invalidate this query so the
 * whole board re-derives from one refetch — no prop-drilled server snapshot.
 */
export function EssentialsBoardContent({ tripId }: { tripId: string }) {
	const { data } = useSuspenseQuery(essentialsBoardQueryOptions(tripId));
	const { board, catalog, bottles } = data;

	return <EssentialsBoard tripId={board.id} provisions={board.essentialProvisions} subGroups={board.tripEssentialGroups} catalog={catalog} bottles={bottles} />;
}
