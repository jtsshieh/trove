"use client";

import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Plus, Trash2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useEffect, useId, useState } from "react";

import { fillFromCapture, useCapture } from "@/lib/capture";
import { FurnitureKind } from "@/generated/prisma/enums";

import { ProductOrders } from "@/app/(app)/orders/_components/product-orders";
import { SupplySizes } from "@/app/(app)/inventory/_components/supply-sizes";
import { GoesWithField } from "@/components/goes-with-field";
import { ItemNatureField } from "@/components/item-nature-field";
import { ItemOrders, type OrderDraft } from "@/components/orders-field";
import { PhotosField } from "@/components/photos-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormMessage, useAppForm, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { generateFurnitureName } from "@/lib/furniture-tile";
import type { ItemImageInput } from "@/lib/item-images";

import type { FurnitureWithOrders } from "./_data/api";
import { useCreateFurniture, useDeleteFurniture, useEditFurniture } from "./_data/mutations";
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
	// Opened from a photo ("Add from photo"): fill in what was read.
	useCapture("home", (capture) => {
		fillFromCapture(form, capture);
		setOpen(true);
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
			if (pathname !== href) router.push(href);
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
}: {
	furniture: FurnitureWithOrders | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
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
						<FurnitureBody form={form} brandNames={brandNames} disabled={isPending} supply={!!furniture?.item && furniture.item.nature !== "Durable"} />
						{furniture?.item && <ItemNatureField itemId={furniture.item.id} nature={furniture.item.nature} options={["Launderable", "Consumable"]} />}
						{furniture?.item && <SupplySizes itemId={furniture.item.id} disabled={isPending} />}
						{furniture && <GoesWithField recordId={furniture.id} />}
						{furniture?.item?.nature === "Consumable" ? (
							<ProductOrders app="home" itemId={furniture.id} />
						) : (
							furniture && <ItemOrders orders={furniture.orders ?? []} app="home" itemId={furniture.id} />
						)}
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
function FurnitureBody({ form, brandNames, disabled, supply }: { form: AppForm<any>; brandNames: string[]; disabled: boolean; supply?: boolean }) {
	return (
		<div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
			<PhotosField form={form} disabled={disabled} />
			<FurnitureFields form={form} brandNames={brandNames} disabled={disabled} supply={supply} />
		</div>
	);
}

/** The item's fields: what it is, its brand and line, size, when it came, and the orders it came from. */
function FurnitureFields({
	form,
	brandNames,
	disabled,
	supply,
}: {
	form: AppForm<any>;
	brandNames: string[];
	disabled: boolean;
	/** Laundry or Stock counts its pieces, so it has no Qty of its own. */
	supply?: boolean;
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
				{!supply && (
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
