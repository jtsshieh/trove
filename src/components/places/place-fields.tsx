"use client";

import { CornerDownRight } from "lucide-react";
import { useId } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { type AppForm, FormField, FormItem } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePlacePaths } from "@/lib/places";

/**
 * A place picked from the user's places, for bathroom stock units. Null until one
 * is picked, which the placeholder asks for: nothing is put somewhere silently.
 */
export function PlaceSelect({
	value,
	onChange,
	disabled,
	id,
	placeholder = "Choose a place",
}: {
	value: string | null;
	onChange: (placeId: string | null) => void;
	disabled?: boolean;
	id?: string;
	placeholder?: string;
}) {
	const places = usePlacePaths();
	return (
		<Select
			value={value}
			onValueChange={(next) => onChange((next as string | null) ?? null)}
			disabled={disabled}
			items={(places ?? []).map((p) => ({ value: p.id, label: p.path }))}
		>
			<SelectTrigger id={id} className="w-full" aria-label="Place">
				<SelectValue placeholder={placeholder} />
			</SelectTrigger>
			<SelectContent>
				{(places ?? []).map((place) => (
					// Spots sit indented under their place, and the trigger shows the full path.
					<SelectItem key={place.id} value={place.id} style={{ paddingLeft: `${8 + place.depth * 16}px` }}>
						{place.depth > 0 && <CornerDownRight className="text-muted-foreground size-3.5" />}
						{place.name}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

/** "I no longer have this": archived items stay on record but leave lists and trips. */
export function ArchivedCheckbox({
	checked,
	onCheckedChange,
	disabled,
	description = "You no longer have it. It stays on record, but leaves your lists and trips.",
}: {
	checked: boolean;
	onCheckedChange: (archived: boolean) => void;
	disabled?: boolean;
	/** What archiving means for this kind of thing. */
	description?: string;
}) {
	const id = useId();
	return (
		<div className="flex flex-row items-start gap-2.5">
			<Checkbox id={id} disabled={disabled} checked={checked} onCheckedChange={(c) => onCheckedChange(c === true)} className="mt-0.5" />
			<label htmlFor={id} className="flex flex-col gap-0.5">
				<span className="text-sm font-medium">Archived</span>
				<span className="text-meta text-muted-foreground">{description}</span>
			</label>
		</div>
	);
}

/**
 * The Archived checkbox, for an item form whose values carry `archived`. A new
 * item's defaults leave it undefined, which hides the checkbox; an edit's set it
 * to a boolean.
 */
export function ArchivedFormField({ form, disabled, className }: { form: AppForm<any>; disabled?: boolean; className?: string }) {
	const editing = typeof form.watch("archived") === "boolean";
	if (!editing) return null;
	return (
		<FormField
			control={form.control}
			name="archived"
			render={({ field }) => (
				<FormItem className={className}>
					<ArchivedCheckbox checked={!!field.value} onCheckedChange={field.onChange} disabled={disabled} />
				</FormItem>
			)}
		/>
	);
}
