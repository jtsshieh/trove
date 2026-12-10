"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { toast } from "sonner";

import { api } from "@/lib/api/client";
import { linkName, linksQueryOptions, recordOf, setMates, type LinkItem, type Links } from "@/lib/links";

import { containerPackingBoardKeys } from "../containers/_packing/_data/queries";
import { createEssentialProvisions } from "../essentials/_data/api";
import { essentialsBoardQueryOptions } from "../essentials/_data/queries";
import { luggagePackingBoardKeys } from "../luggage/_packing/_data/queries";
import type { EssentialItemPickOption } from "./essential-catalog";
import { essentialRecordId } from "./essential-item";

/**
 * How a trip's things belong together. An attached part (a case on an iPad, a
 * protector on a phone) rides with its host, so the trip lists only the host,
 * saying what's on it; a set's members go together but each is packed itself.
 * Keyed by each item's own record id (an electronic's, a gear item's, a
 * bathroom product's), which is what a trip's essentials point at.
 */

/** "with ESR Case, Screen Protector on": what rides along with a host. */
export function withLine(links: Links, host: LinkItem): string | null {
	const attached = links.items.filter((i) => i.attachedToId === host.id).map((i) => linkName(i).title);
	const on = links.units.filter((u) => u.hostId === host.id).map((u) => links.items.find((i) => i.id === u.itemId));
	const parts = [...attached, ...on.flatMap((i) => (i ? [`${linkName(i).title} on`] : []))];
	return parts.length ? `with ${parts.join(", ")}` : null;
}

export function useTripLinks() {
	const { data: links } = useQuery(linksQueryOptions);
	return useMemo(() => {
		const byRecord = new Map((links?.items ?? []).map((i) => [recordOf(i)?.id, i]));
		return {
			links,
			/** The registry item behind a record. */
			item: (recordId: string | null | undefined) => (recordId ? (byRecord.get(recordId) ?? null) : null),
			/** Attached to something: it goes with its host, so it isn't packed on its own. */
			isAttached: (recordId: string) => !!byRecord.get(recordId)?.attachedToId,
			/** What rides along with it, for its row. */
			withLine: (recordId: string | null | undefined) => {
				const item = recordId ? byRecord.get(recordId) : null;
				return links && item ? withLine(links, item) : null;
			},
		};
	}, [links]);
}

const names = (list: string[]) => (list.length <= 2 ? list.join(" and ") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);

/**
 * Packing one of a set brings the rest to mind, as adding one does on the
 * essentials board: set-mates on the trip but not packed yet are offered
 * "Pack them too"; ones not on the trip at all, "Add them".
 */
export function useSuggestPackSetMates(tripId: string) {
	const queryClient = useQueryClient();
	const { links, item } = useTripLinks();

	return async (recordId: string | null | undefined) => {
		const packedItem = item(recordId);
		if (!links || !packedItem) return;
		const mates = setMates(links.items, packedItem).filter((m) => !m.attachedToId);
		if (mates.length === 0) return;
		const data = await queryClient.fetchQuery(essentialsBoardQueryOptions(tripId)).catch(() => null);
		if (!data) return;
		const provisions = data.board.essentialProvisions;
		const options: EssentialItemPickOption[] = [...data.catalog.bathroom, ...data.catalog.electronic, ...data.catalog.document, ...data.catalog.gear];

		const toPack: { id: string; name: string }[] = [];
		const unplaced: string[] = [];
		const toAdd: { option: EssentialItemPickOption; name: string }[] = [];
		for (const mate of mates) {
			const mateRecord = recordOf(mate)?.id;
			if (!mateRecord) continue;
			const name = linkName(mate).title;
			const onTrip = provisions.filter((p) => essentialRecordId(p) === mateRecord);
			if (onTrip.length) {
				for (const p of onTrip.filter((p) => !p.packed)) {
					// Only what's in a bag can be checked off; the rest needs a place first.
					if (p.containerProvisionId || p.luggageProvisionId) toPack.push({ id: p.id, name });
					else unplaced.push(name);
				}
				continue;
			}
			const option = options.find((o) => o.placedItemId === mateRecord);
			if (option) toAdd.push({ option, name });
		}

		const invalidate = () => {
			void queryClient.invalidateQueries({ queryKey: containerPackingBoardKeys.board(tripId) });
			void queryClient.invalidateQueries({ queryKey: luggagePackingBoardKeys.board(tripId) });
			void queryClient.invalidateQueries({ queryKey: essentialsBoardQueryOptions(tripId).queryKey });
		};
		if (toPack.length) {
			const named = names([...new Set(toPack.map((p) => p.name))]);
			toast(`${named} ${toPack.length === 1 ? "goes" : "go"} with it`, {
				description: "Pack them too?",
				duration: 10000,
				action: {
					label: toPack.length === 1 ? "Pack it" : "Pack them",
					onClick: async () => {
						await Promise.all(toPack.map((p) => api.patch(`/api/essential-provisions/${p.id}/packed`, { packed: true })));
						invalidate();
						toast.success(`Packed ${named}`);
					},
				},
			});
		}
		if (unplaced.length) {
			const named = names([...new Set(unplaced)]);
			toast(`${named} ${unplaced.length === 1 ? "goes" : "go"} with it`, {
				description: `${unplaced.length === 1 ? "It's" : "They're"} on the trip but not in a bag yet.`,
				duration: 8000,
			});
		}
		if (toAdd.length) {
			const named = names(toAdd.map((a) => a.name));
			toast(`${named} ${toAdd.length === 1 ? "goes" : "go"} with it`, {
				description: "Not on this trip yet. Bring them too?",
				duration: 10000,
				action: {
					label: toAdd.length === 1 ? "Add it" : "Add them",
					onClick: async () => {
						await createEssentialProvisions(tripId, { items: toAdd.map(({ option }) => ({ kind: option.kind, itemId: option.itemId })) });
						invalidate();
						toast.success(`Added ${named} to the trip`);
					},
				},
			});
		}
	};
}
