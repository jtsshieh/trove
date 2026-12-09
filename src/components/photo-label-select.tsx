"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** What a photo of an item shows. Stored as the label on the item's photo. */
export const PHOTO_LABELS = ["Front", "Back", "Side", "Top", "Sole", "On model", "Detail", "Tag", "Packaging", "Mine"] as const;

const NONE = "__none";

/**
 * Picks what a photo shows (Front, Back, Detail…), for every item's photo set.
 * A label saved before these choices existed still shows as its own option.
 */
export function PhotoLabelSelect({
	value,
	onValueChange,
	disabled,
	className,
}: {
	value: string | null;
	onValueChange: (label: string | null) => void;
	disabled?: boolean;
	className?: string;
}) {
	const options: string[] = [...PHOTO_LABELS];
	if (value && !options.includes(value)) options.unshift(value);
	return (
		<Select value={value ?? NONE} onValueChange={(v) => onValueChange(!v || v === NONE ? null : (v as string))} disabled={disabled}>
			<SelectTrigger aria-label="What this photo shows" size="sm" className={cn("min-w-0", className)}>
				<SelectValue placeholder="What it shows">{(v: string) => (v === NONE ? "No label" : v)}</SelectValue>
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={NONE}>No label</SelectItem>
				{options.map((label) => (
					<SelectItem key={label} value={label}>
						{label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
