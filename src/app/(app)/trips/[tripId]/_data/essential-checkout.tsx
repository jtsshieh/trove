"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PackageCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import type { EssentialKind } from "@/generated/prisma/enums";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";

import { containerPackingBoardKeys } from "../containers/_packing/_data/queries";
import { luggagePackingBoardKeys } from "../luggage/_packing/_data/queries";

const checkOutRequest = (id: string) => api.post<{ type: "success"; unitId: string | null }>(`/api/essential-provisions/${id}/check-out`, {});
const checkInRequest = (id: string) => api.post<{ type: "success" }>(`/api/essential-provisions/${id}/check-in`, {});

function onMutationError(error: unknown) {
	toast.error(error instanceof ApiError ? error.message : "Something went wrong");
}

/** Refresh both packing boards (a unit's state shows in either view). */
function useInvalidatePacking(tripId: string) {
	const queryClient = useQueryClient();
	return () => {
		void queryClient.invalidateQueries({
			queryKey: containerPackingBoardKeys.board(tripId),
		});
		void queryClient.invalidateQueries({
			queryKey: luggagePackingBoardKeys.board(tripId),
		});
	};
}

/**
 * Bathroom-unit check-out at the packing stage, shared by the container and luggage
 * packing rows. When a bathroom essential is marked packed, `onPacked` opens a prompt
 * to check out an in-stock unit for the trip; once checked out, `badge` shows a chip
 * that returns the unit to stock. `dialog` must be rendered by the caller.
 *
 * A decanted toiletry checks out its travel bottle instead: the bottle goes Out
 * with the trip in Places, and the product stays home untouched.
 */
export function useEssentialCheckout({
	tripId,
	provisionId,
	name,
	essentialKind,
	unitId,
	decant,
}: {
	tripId: string;
	provisionId: string;
	name: string;
	essentialKind?: EssentialKind;
	unitId?: string | null;
	/** The bottle it's decanted into ("in 89 mL bottle"), and whether that's checked out. */
	decant?: { phrase: string; out: boolean } | null;
}) {
	const invalidate = useInvalidatePacking(tripId);
	const checkOut = useMutation({
		mutationFn: () => checkOutRequest(provisionId),
		onSuccess: () => toast.success(decant ? "Bottle checked out for this trip" : "Checked out for this trip"),
		onError: onMutationError,
		onSettled: invalidate,
	});
	const checkIn = useMutation({
		mutationFn: () => checkInRequest(provisionId),
		onSuccess: () => toast.success(decant ? "Bottle checked back in" : "Returned to stock"),
		onError: onMutationError,
		onSettled: invalidate,
	});
	const [prompt, setPrompt] = useState(false);

	const isBathroom = essentialKind === "Bathroom";
	const checkedOut = isBathroom && (decant ? decant.out : !!unitId);

	/** Call right after toggling `packed`; prompts when no unit (or bottle) is out yet. */
	const onPacked = (checked: boolean) => {
		if (checked && isBathroom && !checkedOut) setPrompt(true);
	};

	const badge = checkedOut ? (
		<button
			type="button"
			onClick={(e) => {
				// Inside a row <label>: don't toggle the packed checkbox.
				e.preventDefault();
				e.stopPropagation();
				checkIn.mutate();
			}}
			disabled={checkIn.isPending}
			title={decant ? "Its bottle is checked out for this trip — click to check it back in" : "Checked out for this trip — click to return to stock"}
			className="bg-brand-subtle text-brand inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[0.65rem] font-medium"
		>
			<PackageCheck className="size-3" /> Checked out
		</button>
	) : null;

	const dialog = (
		<Dialog open={prompt} onOpenChange={setPrompt}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{decant ? `Check out the bottle for ${name}?` : `Check out ${name}?`}</DialogTitle>
					<DialogDescription>
						{decant
							? "The travel bottle goes out with this trip in Places; the product stays home, so none of it is used up. You can check the bottle back in anytime."
							: "Mark one in-stock unit as in use for this trip so your bathroom stock stays accurate. You can return it to stock anytime."}
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button variant="secondary" onClick={() => setPrompt(false)} disabled={checkOut.isPending}>
						Not now
					</Button>
					<Button
						loading={checkOut.isPending}
						onClick={async () => {
							try {
								await checkOut.mutateAsync();
								setPrompt(false);
							} catch {
								// onError toast already shown; keep the prompt for a retry.
							}
						}}
					>
						Check out
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);

	return { onPacked, badge, dialog };
}
