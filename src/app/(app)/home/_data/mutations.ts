import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/errors";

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
