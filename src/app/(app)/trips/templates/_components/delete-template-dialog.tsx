"use client";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import type { EssentialGroupWithItems } from "../_data/api";
import { useDeleteEssentialGroup } from "../_data/mutations";

/** Confirm before deleting a template. Trips that imported it keep their items. */
export function DeleteTemplateDialog({
	open,
	onOpenChange,
	onDeleted,
	template,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onDeleted?: () => void;
	template: EssentialGroupWithItems;
}) {
	const deleteGroup = useDeleteEssentialGroup();

	async function confirm() {
		try {
			await deleteGroup.mutateAsync(template.id);
			toast.success("Template deleted");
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
					<DialogTitle>Delete {template.name}?</DialogTitle>
					<DialogDescription>Trips that imported it keep their items.</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button variant="outline" disabled={deleteGroup.isPending} onClick={() => onOpenChange(false)}>
						Keep it
					</Button>
					<Button variant="destructive" loading={deleteGroup.isPending} onClick={confirm}>
						Delete
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
