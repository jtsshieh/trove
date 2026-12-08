"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import type { OutfitWithItems } from "../_data/fetchers";
import { useDeleteOutfit } from "../_data/mutations";

/** Confirm before deleting a template. Days already assigned keep their snapshot. */
export function DeleteOutfitDialog({
	open,
	onOpenChange,
	onDeleted,
	outfit,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onDeleted?: () => void;
	outfit: OutfitWithItems;
}) {
	const deleteOutfit = useDeleteOutfit();

	async function confirm() {
		try {
			await deleteOutfit.mutateAsync(outfit.id);
			onOpenChange(false);
			onDeleted?.();
		} catch {
			/* onError toast already shown */
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Delete {outfit.name}?</DialogTitle>
					<DialogDescription>Trip days you already put it on keep their pieces.</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button variant="outline" disabled={deleteOutfit.isPending} onClick={() => onOpenChange(false)}>
						Keep it
					</Button>
					<Button variant="destructive" loading={deleteOutfit.isPending} onClick={confirm}>
						Delete
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
