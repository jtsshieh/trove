"use client";

import { Plus, Trash2 } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

import { fillFromCapture, useCapture } from "@/lib/capture";
import { GoesWithField } from "@/components/goes-with-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, useAppForm, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PhotosField } from "@/components/photos-field";
import { ArchivedCheckbox } from "@/components/places/place-fields";
import { generatePackingGearName } from "@/lib/packing-gear-tile";
import { BrandLineFields, ColorField } from "../_components/brand-fields";
import { useCreateLuggage, useDeleteLuggage, useEditLuggage } from "./_data/mutations";
import { createLuggageSchema, editLuggageSchema } from "./_data/schemas";
import type { ItemImageInput, LuggageWithImages } from "@/lib/item-images";

export function CreateLuggageDialog() {
	const [open, setOpen] = useState(false);
	const createLuggage = useCreateLuggage();
	const isPending = createLuggage.isPending;

	const form = useAppForm({
		schema: createLuggageSchema,
		defaultValues: {
			name: "",
			brand: null as string | null,
			line: null as string | null,
			color: null as string | null,
			quantity: 1 as number | undefined,
			images: [] as ItemImageInput[],
		},
	});
	// Opened from a photo ("Add from photo"): fill in what was read.
	useCapture("luggage", (capture) => {
		fillFromCapture(form, capture);
		setOpen(true);
	});

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await createLuggage.mutateAsync(data);
			form.reset();
			setOpen(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	});
	return (
		<Dialog
			open={open}
			onOpenChange={(newOpen) => {
				if (!newOpen) {
					form.reset();
					setOpen(false);
				} else {
					setOpen(true);
				}
			}}
		>
			<DialogTrigger render={<Button aria-label="Add luggage" className="max-sm:w-8 max-sm:px-0" />}>
				<Plus />
				<span className="max-sm:sr-only">Add luggage</span>
			</DialogTrigger>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
				<Form {...form}>
					<form onSubmit={onSubmit} className="flex flex-col gap-5">
						<DialogHeader>
							<DialogTitle>Add luggage</DialogTitle>
						</DialogHeader>
						<LuggageBody form={form} disabled={isPending} />
						<DialogFooter>
							<Button type="submit" loading={isPending}>
								Add
							</Button>
						</DialogFooter>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * Edit a luggage. Controlled: the library opens it when a card is clicked, so one
 * dialog serves the whole grid. Delete sits bottom-left.
 */
export function EditLuggageDialog({
	luggage,
	open,
	onOpenChange,
}: {
	luggage: LuggageWithImages | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const editLuggage = useEditLuggage();
	const isPending = editLuggage.isPending;
	const defaults = () => ({
		name: luggage?.name ?? "",
		brand: luggage?.brandName ?? null,
		line: luggage?.line ?? null,
		color: luggage?.color ?? null,
		quantity: (luggage?.quantity ?? 1) as number | undefined,
		images: (luggage?.images.map(({ key, label }) => ({ key, label })) ?? []) as ItemImageInput[],
		archived: !!luggage?.archivedAt,
	});

	const form = useAppForm({
		schema: editLuggageSchema,
		defaultValues: defaults(),
	});

	const onSubmit = form.handleSubmit(async (data) => {
		if (!luggage) return;
		try {
			await editLuggage.mutateAsync({ id: luggage.id, input: data });
			onOpenChange(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	});

	useEffect(() => {
		form.reset(defaults());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [luggage]);

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) form.reset(defaults());
				onOpenChange(next);
			}}
		>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
				<Form {...form}>
					<form onSubmit={onSubmit} className="flex flex-col gap-5">
						<DialogHeader className="gap-1 pr-8">
							<span className="text-eyebrow text-brand-ink">Edit luggage</span>
							<DialogTitle>{luggage && generatePackingGearName(luggage)}</DialogTitle>
						</DialogHeader>
						<LuggageBody form={form} disabled={isPending} editing />
						{luggage && <GoesWithField recordId={luggage.id} />}
						<DialogFooter className="sm:justify-between">
							{luggage && <DeleteLuggageDialog luggage={luggage} onDeleted={() => onOpenChange(false)} />}
							<Button type="submit" loading={isPending}>
								Save
							</Button>
						</DialogFooter>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * The redesigned dialog body: a large photo on one side and the name/quantity
 * fields on the other. Stacks to a single column on narrow screens.
 */
function LuggageBody({ form, disabled, editing }: { form: AppForm<any>; disabled: boolean; editing?: boolean }) {
	return (
		<div className="flex flex-col gap-5 sm:flex-row sm:gap-5">
			<PhotosField form={form} disabled={disabled} />
			<LuggageFields form={form} disabled={disabled} editing={editing} />
		</div>
	);
}

/** The shared brand/line/name/color/quantity/place fields. */
function LuggageFields({ form, disabled, editing }: { form: AppForm<any>; disabled: boolean; editing?: boolean }) {
	return (
		<div className="flex min-w-0 flex-1 flex-col gap-4">
			<BrandLineFields form={form} disabled={disabled} placeholders={{ brand: "e.g. Away", line: "e.g. Bigger Carry-On" }} />
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<FormField
					control={form.control}
					name="name"
					render={({ field }) => (
						<FormItem className="flex flex-col">
							<FormLabel>Name</FormLabel>
							<Input disabled={disabled} placeholder="e.g. Carry-On" {...field} />
							<FormMessage />
						</FormItem>
					)}
				/>
				<ColorField form={form} disabled={disabled} />
			</div>
			<FormField
				control={form.control}
				name="quantity"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Quantity</FormLabel>
						<Input
							type="number"
							min={1}
							disabled={disabled}
							data-testid="quantity-input"
							{...field}
							value={field.value ?? ""}
							onChange={(event) => field.onChange(event.target.value === "" ? undefined : Math.max(1, Math.trunc(+event.target.value)))}
						/>
						<FormMessage />
					</FormItem>
				)}
			/>
			{editing && (
				<FormField
					control={form.control}
					name="archived"
					render={({ field }) => <ArchivedCheckbox checked={!!field.value} onCheckedChange={field.onChange} disabled={disabled} />}
				/>
			)}
		</div>
	);
}

export function DeleteLuggageDialog({ luggage, onDeleted }: { luggage: LuggageWithImages; onDeleted?: () => void }) {
	const [open, setOpen] = useState(false);
	const deleteLuggage = useDeleteLuggage();
	const isPending = deleteLuggage.isPending;
	const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		e.stopPropagation();
		try {
			await deleteLuggage.mutateAsync(luggage.id);
			setOpen(false);
			onDeleted?.();
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger render={<Button type="button" variant="destructive" />}>
				<Trash2 /> Delete
			</DialogTrigger>
			<DialogContent render={<form onSubmit={onSubmit} />}>
				<DialogHeader>
					<DialogTitle>Delete {generatePackingGearName(luggage)}?</DialogTitle>
					<DialogDescription>Trips that pack it lose it too.</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<DialogClose render={<Button type="button" variant="outline" disabled={isPending} />}>Keep it</DialogClose>
					<Button type="submit" variant="destructive" loading={isPending}>
						Delete
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
