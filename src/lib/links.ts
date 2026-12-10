"use client";

import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { entryTile } from "@/app/(app)/inventory/entry-tile";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { AttachInput, PutOnInput } from "@/lib/domains/links/schemas";
import type { getLinks } from "@/lib/domains/links/service";

/**
 * Client side of how items belong together: every item with its set and host, and
 * the mutations that attach, detach, put on and set. Each one refreshes every
 * query, since a link shows in every app and on the board.
 */

export type Links = Awaited<ReturnType<typeof getLinks>>;
export type LinkItem = Links["items"][number];
export type LinkUnit = Links["units"][number];

export const linksKey = ["item-links"] as const;

export const linksQueryOptions = queryOptions({
	queryKey: linksKey,
	queryFn: () => api.get<Links>("/api/items/links"),
});

/** The section record behind an item, whichever app it's in. */
export const recordOf = (item: LinkItem) =>
	item.clothing ?? item.electronic ?? item.gear ?? item.furniture ?? item.luggage ?? item.container ?? item.document ?? item.bathroomProduct;

/** An item's short name, as its tile shows it ("Magnetic Case"), and its full one. */
export function linkName(item: LinkItem) {
	const tile = entryTile(item);
	return { title: tile.title, label: tile.label ?? tile.title, tile };
}

/** Whether the user still has it: archived items are kept for the record only. */
export const isKept = (item: LinkItem) => !recordOf(item)?.archivedAt;

/** An item's set-mates: the other kept items in its set. */
export function setMates(items: readonly LinkItem[], item: Pick<LinkItem, "id" | "setId"> | undefined | null) {
	if (!item?.setId) return [];
	return items.filter((i) => i.setId === item.setId && i.id !== item.id && isKept(i));
}

function useLinkMutation<I, R>(fn: (input: I) => Promise<R>) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: fn,
		onSuccess: () => void queryClient.invalidateQueries(),
		onError: (error: unknown) => toast.error(error instanceof ApiError ? error.message : "Something went wrong"),
	});
}

export const useAttach = () => useLinkMutation((input: AttachInput) => api.post<{ ok: true; count: number }>("/api/items/attach", input));

export const useDetach = () =>
	useLinkMutation(({ itemId, toPlaceId }: { itemId: string; toPlaceId: string }) => api.post<{ ok: true }>(`/api/items/${itemId}/detach`, { toPlaceId }));

export const useJoinSet = () =>
	useLinkMutation(({ itemId, withItemId }: { itemId: string; withItemId: string }) => api.post<{ setId: string }>(`/api/items/${itemId}/set`, { withItemId }));

export const useLeaveSet = () => useLinkMutation((itemId: string) => api.del<{ ok: true }>(`/api/items/${itemId}/set`));

export const usePutOn = () => useLinkMutation((input: PutOnInput) => api.post<{ ok: true }>("/api/units/put-on", input));

export const useTakeOff = () => useLinkMutation((unitId: string) => api.post<{ ok: true }>(`/api/units/${unitId}/take-off`));
