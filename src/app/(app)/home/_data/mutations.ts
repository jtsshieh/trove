import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { bathroomKeys } from "@/app/(app)/bathroom/_data/queries";
import { ApiError } from "@/lib/api/errors";
import { boardKeys } from "@/lib/places-board-keys";

import * as api from "./api";
import { furnitureKeys } from "./queries";
import type { CreateFurnitureInput, EditFurnitureInput } from "./schemas";

function onMutationError(error: unknown) {
	toast.error(error instanceof ApiError ? error.message : "Something went wrong");
}

function useInvalidateFurniture() {
	const queryClient = useQueryClient();
	return () => void queryClient.invalidateQueries({ queryKey: furnitureKeys.furniture });
}

export function useCreateFurniture() {
	const invalidate = useInvalidateFurniture();
	return useMutation({
		mutationFn: (input: CreateFurnitureInput) => api.createFurniture(input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useEditFurniture() {
	const invalidate = useInvalidateFurniture();
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: EditFurnitureInput }) => api.editFurniture(id, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useDeleteFurniture() {
	const invalidate = useInvalidateFurniture();
	return useMutation({
		mutationFn: (id: string) => api.deleteFurniture(id),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

/**
 * Puts an item through the wash, or back to just kept: its pieces move between
 * the Board's holdings and Laundry's clean / in use / dirty, so both refresh.
 */
export function useSetLaundered() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ itemId, laundered }: { itemId: string; laundered: boolean }) => api.setItemNature(itemId, laundered ? "Launderable" : "Durable"),
		onSuccess: () => {
			for (const queryKey of [furnitureKeys.furniture, bathroomKeys.products, boardKeys.board, boardKeys.logs])
				void queryClient.invalidateQueries({ queryKey });
		},
		onError: onMutationError,
	});
}
