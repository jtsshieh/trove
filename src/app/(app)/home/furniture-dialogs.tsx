"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Plus, Trash2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useEffect, useId, useState } from "react";

import { FurnitureKind } from "@/generated/prisma/enums";

import { ItemOrders, type OrderDraft } from "@/components/orders-field";
import { PhotosField } from "@/components/photos-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormMessage, useAppForm, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { generateFurnitureName } from "@/lib/furniture-tile";
import type { ItemImageInput } from "@/lib/item-images";

import type { FurnitureWithOrders } from "./_data/api";
import { useCreateFurniture, useDeleteFurniture, useEditFurniture, useSetLaundered } from "./_data/mutations";
import { furnitureQueryOptions } from "./_data/queries";
import { createFurnitureSchema, editFurnitureSchema } from "./_data/schemas";
import { HOME_TABS, KIND_META, tabHref, tabOfKind } from "./kinds";
import { ArchivedFormField } from "@/components/places/place-fields";

/** The form's values for a new item, or for editing `furniture`. */
function furnitureDefaults(furniture: FurnitureWithOrders | null) {
	return {
		name: furniture?.name ?? "",
		kind: (furniture?.kind ?? null) as FurnitureKind | null,
		brand: furniture?.brandName ?? null,
		line: furniture?.line ?? null,
		model: furniture?.model ?? null,
		color: furniture?.color ?? null,
		size: furniture?.size ?? null,
		acquiredAt: (furniture?.acquiredAt ?? null) as Date | null,
		archived: (furniture ? !!furniture.archivedAt : undefined) as boolean | undefined,
		forId: (furniture?.forId ?? null) as string | null,
		quantity: (furniture?.quantity ?? 1) as number | undefined,
		notes: furniture?.notes ?? null,
		images: (furniture?.images ?? []).map(({ key, label }) => ({ key, label })) as ItemImageInput[],
		orders: (furniture?.orders ?? []).map(({ retailer, orderNumber, orderedAt, quantity, unitPriceCents, listPriceCents, currency }) => ({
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

/** The brands already used in Home, for the brand field's suggestions. */
function useFurnitureBrandNames(): string[] {
	const { data: furniture } = useQuery(furnitureQueryOptions);
	return [...new Set((furniture ?? []).map((g) => g.brandName).filter((b): b is string => !!b))].sort();
}

/**
 * Add an item, starting as `kind`. With `open` given it's controlled and has no
 * button of its own (the header's Add menu opens it). A new piece filed on
 * another tab takes you there, so you see it land.
 */
export function CreateFurnitureDialog({
	kind = null,
	open: controlledOpen,
	onOpenChange,
}: {
	kind?: FurnitureKind | null;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}) {
	const [ownOpen, setOwnOpen] = useState(false);
	const open = controlledOpen ?? ownOpen;
	const setOpen = onOpenChange ?? setOwnOpen;
	const router = useRouter();
	const pathname = usePathname();
	const createFurniture = useCreateFurniture();
	const isPending = createFurniture.isPending;
	const brandNames = useFurnitureBrandNames();
	const defaults = () => ({ ...furnitureDefaults(null), kind });
	const form = useAppForm({
		schema: createFurnitureSchema,
		defaultValues: defaults(),
	});

	// The Add menu picks the kind before opening.
	useEffect(() => {
		if (open) form.reset(defaults());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, kind]);

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await createFurniture.mutateAsync(data);
			form.reset(defaults());
			setOpen(false);
			const href = tabHref(tabOfKind(data.kind).slug);
			// A part shows inside its piece, wherever that is.
			if (!data.forId && pathname !== href) router.push(href);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	});

	return (
		<Dialog
			open={open}
			onOpenChange={(newOpen) => {
				if (!newOpen) form.reset(defaults());
				setOpen(newOpen);
			}}
		>
			{controlledOpen === undefined && (
				<DialogTrigger render={<Button />}>
					<Plus />
					Add item
				</DialogTrigger>
			)}
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<Form {...form}>
					<form onSubmit={onSubmit} className="space-y-5">
						<DialogHeader>
							<DialogTitle>Add item</DialogTitle>
						</DialogHeader>
						<FurnitureBody form={form} brandNames={brandNames} disabled={isPending} />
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
export function EditFurnitureDialog({
	furniture,
	open,
	onOpenChange,
	onOpenPart,
}: {
	furniture: FurnitureWithOrders | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Opens one of this piece's parts (its desktop, its cable tray) in this dialog. */
	onOpenPart?: (id: string) => void;
}) {
	const editFurniture = useEditFurniture();
	const isPending = editFurniture.isPending;
	const brandNames = useFurnitureBrandNames();
	const defaults = () => furnitureDefaults(furniture);
	const form = useAppForm({
		schema: editFurnitureSchema,
		defaultValues: defaults(),
	});

	const onSubmit = form.handleSubmit(async (data) => {
		if (!furniture) return;
		try {
			// Orders are managed in the Orders app; saving the item leaves them be.
			await editFurniture.mutateAsync({ id: furniture.id, input: { ...data, orders: undefined } });
			onOpenChange(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	});

	useEffect(() => {
		form.reset(defaults());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [furniture]);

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
							<DialogTitle>{furniture ? generateFurnitureName(furniture) : "Edit item"}</DialogTitle>
						</DialogHeader>
						<FurnitureBody
							form={form}
							brandNames={brandNames}
							disabled={isPending}
							selfId={furniture?.id}
							laundered={furniture?.item?.nature === "Launderable"}
						/>
						{furniture?.item && <LaunderedField itemId={furniture.item.id} laundered={furniture.item.nature === "Launderable"} />}
						{!!furniture?.accessories.length && (
							<section aria-labelledby="furniture-parts" className="flex flex-col gap-2">
								<h3 id="furniture-parts" className="text-label">
									Parts
								</h3>
								<div className="flex flex-wrap gap-2" data-testid="furniture-parts">
									{furniture.accessories.map((part) => (
										<Button key={part.id} type="button" variant="outline" size="sm" onClick={() => onOpenPart?.(part.id)}>
											{part.line || part.name}
										</Button>
									))}
								</div>
							</section>
						)}
						{furniture && <ItemOrders orders={furniture.orders ?? []} app="home" itemId={furniture.id} />}
						<DialogFooter className="sm:justify-between">
							{furniture && <DeleteFurnitureDialog furniture={furniture} onDeleted={() => onOpenChange(false)} />}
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
function FurnitureBody({
	form,
	brandNames,
	disabled,
	selfId,
	laundered,
}: {
	form: AppForm<any>;
	brandNames: string[];
	disabled: boolean;
	selfId?: string;
	laundered?: boolean;
}) {
	return (
		<div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
			<PhotosField form={form} disabled={disabled} />
			<FurnitureFields form={form} brandNames={brandNames} disabled={disabled} selfId={selfId} laundered={laundered} />
		</div>
	);
}

/** The item's fields: what it is, its brand and line, size, when it came, and the orders it came from. */
function FurnitureFields({
	form,
	brandNames,
	disabled,
	selfId,
	laundered,
}: {
	form: AppForm<any>;
	brandNames: string[];
	disabled: boolean;
	selfId?: string;
	/** Laundry counts its pieces, so it has no Qty of its own. */
	laundered?: boolean;
}) {
	const brandListId = useId();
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
							items={Object.values(FurnitureKind).map((k) => ({ value: k, label: KIND_META[k].label }))}
						>
							<SelectTrigger className="w-full" aria-label="Kind">
								<SelectValue placeholder="Pick a kind" />
							</SelectTrigger>
							<SelectContent>
								{HOME_TABS.map((tab) => (
									<SelectGroup key={tab.slug}>
										<SelectLabel>{tab.name}</SelectLabel>
										{tab.kinds.map((k) => {
											const Icon = KIND_META[k].icon;
											return (
												<SelectItem key={k} value={k}>
													<Icon className="text-muted-foreground" />
													{KIND_META[k].label}
												</SelectItem>
											);
										})}
									</SelectGroup>
								))}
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
						 * Free-form text + a datalist of the brands already used in Home.
						 */}
						<Input disabled={disabled} placeholder="e.g. FlexiSpot" list={brandListId} {...field} value={field.value ?? ""} />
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
							placeholder="e.g. E7 Pro"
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
							<Input disabled={disabled} placeholder="e.g. Standing Desk Frame" {...field} value={field.value ?? ""} />
							<FormMessage />
						</FormItem>
					)}
				/>
				{!laundered && (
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
				)}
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
						<Input
							disabled={disabled}
							placeholder="e.g. 48 × 30 in"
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
			<GoesWithField form={form} disabled={disabled} selfId={selfId} />
			<ArchivedFormField form={form} disabled={disabled} className="sm:col-span-2" />
		</div>
	);
}

export function DeleteFurnitureDialog({ furniture, onDeleted }: { furniture: FurnitureWithOrders; onDeleted?: () => void }) {
	const [open, setOpen] = useState(false);
	const deleteFurniture = useDeleteFurniture();
	const isPending = deleteFurniture.isPending;
	const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		// The confirm form portals out of the edit form, but React still bubbles its submit there.
		e.stopPropagation();
		try {
			await deleteFurniture.mutateAsync(furniture.id);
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
					<DialogTitle>Delete {generateFurnitureName(furniture)}?</DialogTitle>
					<DialogDescription>It comes out of Home, with its photos and orders.</DialogDescription>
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

const NO_PIECE = "__none";

/** The piece this is part of: a desktop of its desk, a filter of its purifier. */
function GoesWithField({ form, disabled, selfId }: { form: AppForm<any>; disabled: boolean; selfId?: string }) {
	const { data: furniture = [] } = useQuery(furnitureQueryOptions);
	// Only a top-level piece can be gone with, so links stay one level deep.
	const options = furniture.filter((f) => f.id !== selfId && !f.forId).map((f) => ({ value: f.id, label: generateFurnitureName(f) }));
	const items = [{ value: NO_PIECE, label: "Nothing" }, ...options];
	return (
		<FormField
			control={form.control}
			name="forId"
			render={({ field }) => (
				<FormItem className="flex flex-col sm:col-span-2">
					<FormLabel>Part of</FormLabel>
					<Select value={field.value ?? NO_PIECE} onValueChange={(v) => field.onChange(!v || v === NO_PIECE ? null : v)} disabled={disabled} items={items}>
						<SelectTrigger className="w-full" aria-label="Part of">
							<SelectValue placeholder="Nothing" />
						</SelectTrigger>
						<SelectContent>
							{items.map((item) => (
								<SelectItem key={item.value} value={item.value}>
									{item.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}

/**
 * Sheets, pillowcases, a duvet cover: things that go through the wash. Laundry
 * then tracks each piece as clean, in use or dirty, where the Board kept them as
 * one count. Saves straight away, since it moves the pieces, not a field.
 */
function LaunderedField({ itemId, laundered }: { itemId: string; laundered: boolean }) {
	const setLaundered = useSetLaundered();
	const id = useId();
	const on = setLaundered.isPending ? !!setLaundered.variables?.laundered : laundered;
	return (
		<div className="bg-accent/60 text-label flex items-start gap-2.5 rounded-[10px] px-3 py-2">
			<Checkbox
				id={id}
				checked={on}
				disabled={setLaundered.isPending}
				onCheckedChange={(checked) => setLaundered.mutate({ itemId, laundered: !!checked })}
				className="mt-0.5"
			/>
			<label htmlFor={id} className="flex cursor-pointer flex-col">
				Goes through the wash
				<span className="text-meta text-muted-foreground">
					{on ? "On Laundry: each piece is clean, in use or dirty." : "Like sheets or a duvet cover. Laundry tracks each piece as clean, in use or dirty."}
				</span>
			</label>
		</div>
	);
}
