"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/errors";

import { addOrderLine, editOrderHeader, editOrderLine, removeOrderLine } from "./api";
import type { AddLineInput, EditHeaderInput, EditLineInput, LineRef } from "./schemas";

function onMutationError(error: unknown) {
	toast.error(error instanceof ApiError ? error.message : "Something went wrong");
}

/**
 * Orders live on their items, so every app's lists re-read after an order changes.
 * The mutation waits for it, so a new or re-keyed order is in the list by the time
 * the dialog opens it.
 */
function useInvalidateAll() {
	const queryClient = useQueryClient();
	return () => queryClient.invalidateQueries();
}

export function useAddOrderLine() {
	const onSuccess = useInvalidateAll();
	return useMutation({ mutationFn: (input: AddLineInput) => addOrderLine(input), onSuccess, onError: onMutationError });
}

export function useEditOrderLine() {
	const onSuccess = useInvalidateAll();
	return useMutation({
		mutationFn: ({ ref, input }: { ref: LineRef; input: EditLineInput }) => editOrderLine(ref, input),
		onSuccess,
		onError: onMutationError,
	});
}

export function useRemoveOrderLine() {
	const onSuccess = useInvalidateAll();
	return useMutation({ mutationFn: (ref: LineRef) => removeOrderLine(ref), onSuccess, onError: onMutationError });
}

/** Re-heading changes the order's key, so the caller moves to it and then refetches (see HeaderForm). */
export function useEditOrderHeader() {
	return useMutation({ mutationFn: (input: EditHeaderInput) => editOrderHeader(input), onError: onMutationError });
}
