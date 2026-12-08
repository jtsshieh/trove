"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Plus, Trash2 } from "lucide-react";
import { FormEvent, useEffect, useId, useState } from "react";

import { GearKind } from "@/generated/prisma/enums";

import { OrdersField, type OrderDraft } from "@/components/orders-field";
import { PhotosField } from "@/components/photos-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormMessage, useAppForm, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { generateGearName } from "@/lib/gear-tile";
import type { ItemImageInput } from "@/lib/item-images";

import type { GearWithOrders } from "./_data/api";
import { useCreateGear, useDeleteGear, useEditGear } from "./_data/mutations";
import { gearQueryOptions } from "./_data/queries";
import { createGearSchema, editGearSchema } from "./_data/schemas";
import { KIND_META } from "./kinds";

/** The form's values for a new item, or for editing `gear`. */
function gearDefaults(gear: GearWithOrders | null) {
	return {
		name: gear?.name ?? "",
		kind: (gear?.kind ?? null) as GearKind | null,
		brand: gear?.brandName ?? null,
		line: gear?.line ?? null,
		model: gear?.model ?? null,
		color: gear?.color ?? null,
		size: gear?.size ?? null,
		acquiredAt: (gear?.acquiredAt ?? null) as Date | null,
		inStorage: (gear?.inStorage ?? false) as boolean | undefined,
		quantity: (gear?.quantity ?? 1) as number | undefined,
		notes: gear?.notes ?? null,
		images: (gear?.images ?? []).map(({ key, label }) => ({ key, label })) as ItemImageInput[],
		orders: (gear?.orders ?? []).map(({ retailer, orderNumber, orderedAt, quantity, unitPriceCents, listPriceCents, currency }) => ({
			retailer,
			orderNumber,
			orderedAt,
			quantity,
			unitPriceCents,
			listPriceCents,
			currency,
		})) as OrderDraft[],
	};
}

/** The brands already used on gear, for the brand field's suggestions. */
function useGearBrandNames(): string[] {
	const { data: gear } = useQuery(gearQueryOptions);
	return [...new Set((gear ?? []).map((g) => g.brandName).filter((b): b is string => !!b))].sort();
}

export function CreateGearDialog() {
	const [open, setOpen] = useState(false);
	const createGear = useCreateGear();
	const isPending = createGear.isPending;
	const brandNames = useGearBrandNames();
	const form = useAppForm({
		schema: createGearSchema,
		defaultValues: gearDefaults(null),
	});

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await createGear.mutateAsync(data);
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
				if (!newOpen) form.reset();
				setOpen(newOpen);
			}}
		>
			<DialogTrigger render={<Button />}>
				<Plus />
				Add item
			</DialogTrigger>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<Form {...form}>
					<form onSubmit={onSubmit} className="space-y-5">
						<DialogHeader>
							<DialogTitle>Add item</DialogTitle>
						</DialogHeader>
						<GearBody form={form} brandNames={brandNames} disabled={isPending} />
						<DialogFooter>
							<Button type="submit" loading={isPending}>
								Add item
							</Button>
						</DialogFooter>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * Edit an item. Controlled: the list opens it when a tile is clicked, so one
 * dialog serves the whole list. Delete lives here rather than on every tile.
 */
export function EditGearDialog({ gear, open, onOpenChange }: { gear: GearWithOrders | null; open: boolean; onOpenChange: (open: boolean) => void }) {
	const editGear = useEditGear();
	const isPending = editGear.isPending;
	const brandNames = useGearBrandNames();
	const defaults = () => gearDefaults(gear);
	const form = useAppForm({
		schema: editGearSchema,
		defaultValues: defaults(),
	});

	const onSubmit = form.handleSubmit(async (data) => {
		if (!gear) return;
		try {
			await editGear.mutateAsync({ id: gear.id, input: data });
			onOpenChange(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	});

	useEffect(() => {
		form.reset(defaults());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [gear]);

	return (
		<Dialog
			open={open}
			onOpenChange={(newOpen) => {
				if (!newOpen) form.reset(defaults());
				onOpenChange(newOpen);
			}}
		>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<Form {...form}>
					<form onSubmit={onSubmit} className="space-y-5">
						<DialogHeader className="gap-1 pr-8">
							<span className="text-eyebrow text-brand-ink">Edit item</span>
							<DialogTitle>{gear ? generateGearName(gear) : "Edit item"}</DialogTitle>
						</DialogHeader>
						<GearBody form={form} brandNames={brandNames} disabled={isPending} />
						<DialogFooter className="sm:justify-between">
							{gear && <DeleteGearDialog gear={gear} onDeleted={() => onOpenChange(false)} />}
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

/** The dialog body: a large photo on one side and the item's fields on the other. */
function GearBody({ form, brandNames, disabled }: { form: AppForm<any>; brandNames: string[]; disabled: boolean }) {
	return (
		<div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
			<PhotosField form={form} disabled={disabled} />
			<GearFields form={form} brandNames={brandNames} disabled={disabled} />
		</div>
	);
}

/** The item's fields: what it is, its brand and line, size, when it came, and the orders it came from. */
function GearFields({ form, brandNames, disabled }: { form: AppForm<any>; brandNames: string[]; disabled: boolean }) {
	const brandListId = useId();
	const storageId = useId();
	return (
		<div className="grid min-w-0 flex-1 grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
			<FormField
				control={form.control}
				name="kind"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Kind</FormLabel>
						<Select
							value={field.value ?? null}
							onValueChange={(value) => value && field.onChange(value)}
							disabled={disabled}
							items={Object.values(GearKind).map((k) => ({ value: k, label: KIND_META[k].label }))}
						>
							<SelectTrigger className="w-full" aria-label="Kind">
								<SelectValue placeholder="Pick a kind" />
							</SelectTrigger>
							<SelectContent>
								{Object.values(GearKind).map((k) => {
									const Icon = KIND_META[k].icon;
									return (
										<SelectItem key={k} value={k}>
											<Icon className="text-muted-foreground" />
											{KIND_META[k].label}
										</SelectItem>
									);
								})}
							</SelectContent>
						</Select>
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="brand"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Brand</FormLabel>
						{/*
						 * Free-form text + a datalist of the brands already used on gear.
						 */}
						<Input disabled={disabled} placeholder="e.g. Hydro Flask" list={brandListId} {...field} value={field.value ?? ""} />
						<datalist id={brandListId}>
							{brandNames.map((brand) => (
								<option key={brand} value={brand}>
									{brand}
								</option>
							))}
						</datalist>
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="line"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Line</FormLabel>
						<Input
							disabled={disabled}
							placeholder="e.g. Flex Lid"
							{...field}
							value={field.value ?? ""}
							onChange={(e) => field.onChange(e.target.value || null)}
						/>
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="color"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Color</FormLabel>
						<Input disabled={disabled} placeholder="e.g. White" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value || null)} />
						<FormMessage />
					</FormItem>
				)}
			/>
			<div className="flex gap-3 sm:col-span-2">
				<FormField
					control={form.control}
					name="name"
					render={({ field }) => (
						<FormItem className="flex min-w-0 flex-1 flex-col">
							<FormLabel>What it is</FormLabel>
							<Input disabled={disabled} placeholder="e.g. Wide Mouth Bottle" {...field} value={field.value ?? ""} />
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="quantity"
					render={({ field }) => (
						<FormItem className="flex w-16 shrink-0 flex-col">
							<FormLabel>Qty</FormLabel>
							<Input
								type="number"
								min={1}
								disabled={disabled}
								placeholder="1"
								{...field}
								value={field.value ?? ""}
								onChange={(event) => field.onChange(event.target.value === "" ? undefined : Math.max(1, Math.trunc(+event.target.value)))}
							/>
							<FormMessage />
						</FormItem>
					)}
				/>
			</div>
			<FormField
				control={form.control}
				name="model"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Model number</FormLabel>
						<Input
							disabled={disabled}
							placeholder="Optional"
							spellCheck={false}
							{...field}
							value={field.value ?? ""}
							onChange={(e) => field.onChange(e.target.value || null)}
						/>
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="size"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Size</FormLabel>
						<Input disabled={disabled} placeholder="e.g. 20 oz" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value || null)} />
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="acquiredAt"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Acquired</FormLabel>
						<Input
							type="date"
							disabled={disabled}
							value={field.value ? format(field.value as Date, "yyyy-MM-dd") : ""}
							onChange={(event) => field.onChange(event.target.value ? new Date(`${event.target.value}T00:00:00`) : null)}
						/>
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="notes"
				render={({ field }) => (
					<FormItem className="flex flex-col sm:col-span-2">
						<FormLabel>Notes</FormLabel>
						<Textarea disabled={disabled} placeholder="Anything worth remembering" {...field} value={field.value ?? ""} />
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="inStorage"
				render={({ field }) => (
					<FormItem className="flex flex-row items-start gap-2.5 sm:col-span-2">
						<Checkbox id={storageId} disabled={disabled} checked={!!field.value} onCheckedChange={(c) => field.onChange(c === true)} className="mt-0.5" />
						<label htmlFor={storageId} className="flex flex-col gap-0.5">
							<span className="text-sm font-medium">In long-term storage</span>
							<span className="text-meta text-muted-foreground">Kept, but not in everyday use.</span>
						</label>
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="orders"
				render={({ field }) => (
					<FormItem className="flex flex-col sm:col-span-2">
						<FormLabel>Orders</FormLabel>
						<OrdersField
							disabled={disabled}
							value={(field.value ?? []) as OrderDraft[]}
							onChange={(orders) => {
								field.onChange(orders);
								// The first order dates the item unless a date was set by hand.
								const first = orders
									.map((o) => o.orderedAt)
									.filter((d): d is Date => !!d)
									.sort((a, b) => +a - +b)[0];
								if (first && !form.getValues().acquiredAt) form.setValue("acquiredAt", first);
							}}
						/>
						<FormMessage />
					</FormItem>
				)}
			/>
		</div>
	);
}

export function DeleteGearDialog({ gear, onDeleted }: { gear: GearWithOrders; onDeleted?: () => void }) {
	const [open, setOpen] = useState(false);
	const deleteGear = useDeleteGear();
	const isPending = deleteGear.isPending;
	const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		// The confirm form portals out of the edit form, but React still bubbles its submit there.
		e.stopPropagation();
		try {
			await deleteGear.mutateAsync(gear.id);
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
					<DialogTitle>Delete {generateGearName(gear)}?</DialogTitle>
					<DialogDescription>It comes out of your gear, with its photos and orders.</DialogDescription>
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
