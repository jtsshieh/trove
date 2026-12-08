import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/errors";

import * as api from "./api";
import { gearKeys } from "./queries";
import type { CreateGearInput, EditGearInput } from "./schemas";

function onMutationError(error: unknown) {
	toast.error(error instanceof ApiError ? error.message : "Something went wrong");
}

function useInvalidateGear() {
	const queryClient = useQueryClient();
	return () => void queryClient.invalidateQueries({ queryKey: gearKeys.gear });
}

export function useCreateGear() {
	const invalidate = useInvalidateGear();
	return useMutation({
		mutationFn: (input: CreateGearInput) => api.createGear(input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useEditGear() {
	const invalidate = useInvalidateGear();
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: EditGearInput }) => api.editGear(id, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useDeleteGear() {
	const invalidate = useInvalidateGear();
	return useMutation({
		mutationFn: (id: string) => api.deleteGear(id),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}
