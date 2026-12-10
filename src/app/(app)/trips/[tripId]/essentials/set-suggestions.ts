"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { linkName, linksQueryOptions, recordOf, setMates } from "@/lib/links";

import type { EssentialItemPickOption } from "../_data/essential-catalog";
import { resolveEssentialItem } from "../_data/essential-item";
import { useCreateEssentialProvisions } from "./_data/mutations";
import { essentialsBoardQueryOptions } from "./_data/queries";

/**
 * After essentials are added, the rest of their sets: a toothbrush brings its
 * case and charger to mind. Offers the members the trip doesn't have yet in one
 * toast, "Add them" adding each once.
 */
export function useSuggestSetMates(tripId: string, options: readonly EssentialItemPickOption[]) {
	const queryClient = useQueryClient();
	const { data: links } = useQuery(linksQueryOptions);
	const create = useCreateEssentialProvisions(tripId);

	return (added: readonly EssentialItemPickOption[]) => {
		if (!links) return;
		const board = queryClient.getQueryData(essentialsBoardQueryOptions(tripId).queryKey);
		// What the trip has, by the record each pick names (a bathroom size, by its product).
		const onTripIds = new Set((board?.board.essentialProvisions ?? []).map((p) => resolveEssentialItem(p).itemId));
		const onTrip = new Set([...options.filter((o) => onTripIds.has(o.itemId)).map((o) => o.placedItemId), ...added.map((o) => o.placedItemId)]);
		const byRecord = new Map(links.items.map((i) => [recordOf(i)?.id, i]));

		const suggestions = new Map<string, { option: EssentialItemPickOption; name: string }>();
		for (const pick of added)
			for (const mate of setMates(links.items, byRecord.get(pick.placedItemId))) {
				const recordId = recordOf(mate)?.id;
				if (!recordId || onTrip.has(recordId) || suggestions.has(recordId)) continue;
				const option = options.find((o) => o.placedItemId === recordId);
				if (option) suggestions.set(recordId, { option, name: linkName(mate).title });
			}
		if (suggestions.size === 0) return;

		const list = [...suggestions.values()];
		const names = list.map((s) => s.name);
		const named = names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
		toast(`${named} ${list.length === 1 ? "goes" : "go"} with it`, {
			description: "Bring them too?",
			duration: 10000,
			action: {
				label: list.length === 1 ? "Add it" : "Add them",
				onClick: () =>
					create.mutate(
						{ items: list.map(({ option }) => ({ kind: option.kind, itemId: option.itemId })) },
						{ onSuccess: () => toast.success(`Added ${named}`) },
					),
			},
		});
	};
}
