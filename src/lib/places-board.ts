"use client";

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { BulkTransitionInput, TransitionInput } from "@/lib/domains/places/holding-schemas";
import type { getHistory, getItemHistory } from "@/lib/domains/places/history";
import type { getBoard } from "@/lib/domains/places/holdings";
import { boardKeys } from "@/lib/places-board-keys";

/** Client side of the Inventory board: where everything is, the logs, and the mutations that change them. */

export type Board = Awaited<ReturnType<typeof getBoard>>;
export type BoardEntry = Board["entries"][number];

export { boardKeys };

export const boardQueryOptions = queryOptions({
	queryKey: boardKeys.board,
	queryFn: () => api.get<Board>("/api/places/board"),
});

export type History = Awaited<ReturnType<typeof getHistory>>;
export type HistoryEvent = History["events"][number];

/** The newest `limit` lines of the log across everything; a bigger limit shows more. */
export const historyQueryOptions = (limit: number) =>
	queryOptions({
		queryKey: boardKeys.log(limit),
		queryFn: () => api.get<History>("/api/places/history", { limit }),
	});

export type ItemHistory = Awaited<ReturnType<typeof getItemHistory>>;

/** One item's log: its moves, and a supply's purchases and units started and used up. */
export function useItemHistory(itemId: string | null) {
	return useQuery({
		queryKey: boardKeys.history(itemId ?? ""),
		queryFn: () => api.get<ItemHistory>(`/api/items/${itemId}/history`),
		enabled: !!itemId,
	});
}

export function useTransition() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: TransitionInput) => api.post<{ ok: true }>("/api/places/transitions", input),
		// Counts and places show in every section, so every list re-reads.
		onSuccess: () => void queryClient.invalidateQueries(),
		onError: (error: unknown) => toast.error(error instanceof ApiError ? error.message : "Something went wrong"),
	});
}

/** Many changes from the board's selection, in one transaction. */
export function useBulkTransition() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: BulkTransitionInput) => api.post<{ ok: true; count: number }>("/api/places/transitions/bulk", input),
		onSuccess: () => void queryClient.invalidateQueries(),
		onError: (error: unknown) => toast.error(error instanceof ApiError ? error.message : "Something went wrong"),
	});
}
