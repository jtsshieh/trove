import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/errors";
import { boardKeys } from "@/lib/places-board-keys";

import * as api from "./api";
import type { SupplyHomeRef } from "./api";
import { bathroomKeys } from "./queries";
import type { CreateBathroomProductInput, EditBathroomProductInput, EditBathroomTypeInput } from "./schemas";
import type {
	AddBatchInput,
	BulkMarkUnitsInput,
	CreateVariantInput,
	EditVariantInput,
	FinishUnitInput,
	MoveUnitsInput,
	OpenUnitInput,
	RefillUnitInput,
	UseOneInput,
} from "@/lib/domains/supplies/schemas";

function onMutationError(error: unknown) {
	toast.error(error instanceof ApiError ? error.message : "Something went wrong");
}

/** The catalog reflects any product/variant write. */
function useInvalidateProducts() {
	const queryClient = useQueryClient();
	return () => {
		void queryClient.invalidateQueries({ queryKey: bathroomKeys.products });
	};
}

/** The types list + brand picker reflect any type write. */
function useInvalidateTypes() {
	const queryClient = useQueryClient();
	return () => {
		void queryClient.invalidateQueries({ queryKey: bathroomKeys.types });
		void queryClient.invalidateQueries({ queryKey: bathroomKeys.products });
	};
}

/**
 * Stock-changing actions (buy/open/finish/refill/use/wash/move/check in) move units between states AND
 * change per-variant on-hand counts, so they invalidate the units list (the Out
 * tab), the products (whose per-variant stock reads those counts), and Inventory's
 * board and log, which show the same stock.
 */
function useInvalidateStock() {
	const queryClient = useQueryClient();
	return () => {
		void queryClient.invalidateQueries({ queryKey: bathroomKeys.units });
		void queryClient.invalidateQueries({ queryKey: bathroomKeys.products });
		void queryClient.invalidateQueries({ queryKey: boardKeys.board });
		void queryClient.invalidateQueries({ queryKey: boardKeys.logs });
		// A purchase is an order line too.
		void queryClient.invalidateQueries({ queryKey: ["orders"] });
	};
}

export function useCreateBathroomProduct() {
	const invalidate = useInvalidateProducts();
	return useMutation({
		mutationFn: (input: CreateBathroomProductInput) => api.createBathroomProduct(input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useEditBathroomProduct() {
	const invalidate = useInvalidateProducts();
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: EditBathroomProductInput }) => api.editBathroomProduct(id, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useDeleteBathroomProduct() {
	const invalidate = useInvalidateProducts();
	return useMutation({
		mutationFn: (id: string) => api.deleteBathroomProduct(id),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useAddBathroomVariant() {
	const invalidate = useInvalidateProducts();
	return useMutation({
		mutationFn: ({ productId, input }: { productId: string; input: CreateVariantInput }) => api.addBathroomVariant(productId, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useEditBathroomVariant() {
	const invalidate = useInvalidateProducts();
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: EditVariantInput }) => api.editBathroomVariant(id, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useDeleteBathroomVariant() {
	const invalidate = useInvalidateProducts();
	return useMutation({
		mutationFn: (id: string) => api.deleteBathroomVariant(id),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

/** A size for a supply outside Bathroom, added by its item. */
export function useAddItemVariant() {
	const invalidate = useInvalidateProducts();
	return useMutation({
		mutationFn: ({ itemId, input }: { itemId: string; input: CreateVariantInput }) => api.addItemVariant(itemId, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

/** Deleting a size never bought or used; one that was stays, with its history. */
export function useDeleteUnusedVariant() {
	const invalidate = useInvalidateProducts();
	return useMutation({
		mutationFn: (id: string) => api.deleteUnusedVariant(id),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useAddBathroomBatch() {
	const invalidate = useInvalidateStock();
	return useMutation({
		mutationFn: ({ variantId, input }: { variantId: string; input: AddBatchInput }) => api.addBathroomBatch(variantId, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

/** Setting where a supply is used and where its spares wait. */
export function useSetSupplyHomes() {
	const invalidate = useInvalidateStock();
	return useMutation({
		mutationFn: ({ itemId, homes }: { itemId: string; homes: SupplyHomeRef[] }) => api.setSupplyHomes(itemId, homes),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

/** "Use one" of a variant — retires a single on-hand unit (drops on-hand by one). */
export function useUseOneBathroomVariant() {
	const invalidate = useInvalidateStock();
	return useMutation({
		mutationFn: ({ variantId, input }: { variantId: string; input?: UseOneInput }) => api.useOneBathroomVariant(variantId, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useOpenBathroomUnit() {
	const invalidate = useInvalidateStock();
	return useMutation({
		mutationFn: ({ variantId, input }: { variantId: string; input: OpenUnitInput }) => api.openBathroomUnit(variantId, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useFinishBathroomUnit() {
	const invalidate = useInvalidateStock();
	return useMutation({
		mutationFn: ({ variantId, input }: { variantId: string; input: FinishUnitInput }) => api.finishBathroomUnit(variantId, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useRefillBathroomUnit() {
	const invalidate = useInvalidateStock();
	return useMutation({
		mutationFn: ({ variantId, input }: { variantId: string; input: RefillUnitInput }) => api.refillBathroomUnit(variantId, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useCheckInBathroomUnit() {
	const invalidate = useInvalidateStock();
	return useMutation({
		mutationFn: (id: string) => api.checkInBathroomUnit(id),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useBulkMarkBathroomUnits() {
	const invalidate = useInvalidateStock();
	return useMutation({
		mutationFn: ({ variantId, input }: { variantId: string; input: BulkMarkUnitsInput }) => api.bulkMarkBathroomUnits(variantId, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useMoveBathroomUnits() {
	const invalidate = useInvalidateStock();
	return useMutation({
		mutationFn: ({ variantId, input }: { variantId: string; input: MoveUnitsInput }) => api.moveBathroomUnits(variantId, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useCreateBathroomType() {
	const invalidate = useInvalidateTypes();
	return useMutation({
		mutationFn: api.createBathroomType,
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useEditBathroomType() {
	const invalidate = useInvalidateTypes();
	return useMutation({
		mutationFn: ({ name, input }: { name: string; input: EditBathroomTypeInput }) => api.editBathroomType(name, input),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}

export function useDeleteBathroomType() {
	const invalidate = useInvalidateTypes();
	return useMutation({
		mutationFn: (name: string) => api.deleteBathroomType(name),
		onSuccess: invalidate,
		onError: onMutationError,
	});
}
