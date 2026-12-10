"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import { toast } from "sonner";

import type { ItemNature } from "@/generated/prisma/enums";
import { Checkbox } from "@/components/ui/checkbox";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";

type SupplyNature = Exclude<ItemNature, "Durable">;

/** What each way of tracking says, off and on. */
const COPY: Record<SupplyNature, { label: string; off: string; on: string }> = {
	Launderable: {
		label: "Goes through the wash",
		off: "Like sheets or a duvet cover. Laundry tracks each piece as clean, in use or dirty.",
		on: "On Laundry: each piece is clean, in use or dirty.",
	},
	Consumable: {
		label: "Used up and restocked",
		off: "Like a screen protector or a filter. Inventory › Stock counts what's left, and Buy adds more.",
		on: "On Inventory › Stock: Buy adds more, and its purchases are kept there.",
	},
};

/**
 * Changes how an item is tracked: kept, or a supply. Its pieces move between the
 * Board's holdings and units (and a used-up one's orders become its batches), so
 * every list reads it again.
 */
function useSetItemNature() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ itemId, nature }: { itemId: string; nature: ItemNature }) => api.put(`/api/items/${itemId}/nature`, { nature }),
		onSuccess: () => queryClient.invalidateQueries(),
		onError: (error) => toast.error(error instanceof ApiError ? error.message : "Something went wrong"),
	});
}

/**
 * A checkbox for each way an item can be a supply (Home: through the wash, or
 * used up; Gear and Electronics: used up). At most one is on; none is just kept.
 * Saves straight away, since it moves the pieces, not a field.
 */
export function ItemNatureField({ itemId, nature, options }: { itemId: string; nature: ItemNature; options: SupplyNature[] }) {
	const setNature = useSetItemNature();
	const current = setNature.isPending ? setNature.variables.nature : nature;
	return (
		<div className="flex flex-col gap-2">
			{options.map((option) => (
				<NatureCheckbox
					key={option}
					option={option}
					on={current === option}
					disabled={setNature.isPending}
					onChange={(on) => setNature.mutate({ itemId, nature: on ? option : "Durable" })}
				/>
			))}
		</div>
	);
}

function NatureCheckbox({ option, on, disabled, onChange }: { option: SupplyNature; on: boolean; disabled: boolean; onChange: (on: boolean) => void }) {
	const id = useId();
	const copy = COPY[option];
	return (
		<div className="bg-accent/60 text-label flex items-start gap-2.5 rounded-[10px] px-3 py-2">
			<Checkbox id={id} checked={on} disabled={disabled} onCheckedChange={(checked) => onChange(!!checked)} className="mt-0.5" />
			<label htmlFor={id} className="flex cursor-pointer flex-col">
				{copy.label}
				<span className="text-meta text-muted-foreground">{on ? copy.on : copy.off}</span>
			</label>
		</div>
	);
}
