"use client";

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { toast } from "sonner";

import type { Place } from "@/generated/prisma/client";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { CreatePlaceInput, EditPlaceInput } from "@/lib/domains/places/schemas";
import { placePaths, type PlacePath } from "@/lib/place-paths";

/** Client side of the user's places: fetchers, the shared query, and mutations. */

export const placesKeys = { places: ["places"] as const, itemPlaces: ["item-places"] as const };

export const placesQueryOptions = queryOptions({
	queryKey: placesKeys.places,
	queryFn: () => api.get<Place[]>("/api/places"),
	staleTime: 60_000,
});

/** The user's places in order; the first is where most things are kept. */
export function usePlaces() {
	return useQuery(placesQueryOptions).data;
}

/**
 * The places as a tree, each with its full path: Home, Home › Storage, Dorm, Dorm ›
 * Storage. Pickers list these so two spots with one name never read the same.
 */
export function usePlacePaths(): PlacePath[] | undefined {
	const places = usePlaces();
	return useMemo(() => (places ? placePaths(places) : undefined), [places]);
}

export const itemPlacesQueryOptions = queryOptions({
	queryKey: placesKeys.itemPlaces,
	queryFn: () => api.get<Record<string, string>>("/api/items/places"),
	staleTime: 60_000,
});

/**
 * Where an item is kept, looked up by its own record's id (a clothing or gear
 * id). Holdings are the only record of it, so this reads them from the Places
 * side; null when the item isn't at one place (split, not placed yet).
 */
export function useItemPlace() {
	const { data } = useQuery(itemPlacesQueryOptions);
	return useCallback((itemId: string) => data?.[itemId] ?? null, [data]);
}

function onMutationError(error: unknown) {
	toast.error(error instanceof ApiError ? error.message : "Something went wrong");
}

function useInvalidatePlaces() {
	const queryClient = useQueryClient();
	// The Places board and every place picker read places, so everything re-reads.
	return () => void queryClient.invalidateQueries();
}

export function useCreatePlace() {
	const invalidate = useInvalidatePlaces();
	return useMutation({
		mutationFn: (input: CreatePlaceInput) => api.post<Place>("/api/places", input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useEditPlace() {
	const invalidate = useInvalidatePlaces();
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: EditPlaceInput }) => api.patch<Place>(`/api/places/${id}`, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useDeletePlace() {
	// Items kept there lose their place, so every list re-reads.
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, moveTo }: { id: string; moveTo: string | null }) =>
			api.del<{ ok: true }>(`/api/places/${id}${moveTo ? `?${new URLSearchParams({ moveTo })}` : ""}`),
		onSuccess: () => void queryClient.invalidateQueries(),
		onError: onMutationError,
	});
}

/** What every durable item carries: its id, to look up where it is, and when it was archived. */
export interface Placed {
	id: string;
	archivedAt: Date | null;
}
