"use client";

import { fillFromCapture, useCapture } from "@/lib/capture";
import type { Brand, ClothingOrder, ClothingType } from "@/generated/prisma/client";
import type { ClothingCategory } from "@/generated/prisma/enums";
import { format } from "date-fns";
import { Plus, Trash2 } from "lucide-react";
import React, { FormEvent, useEffect, useState } from "react";

import { GoesWithField } from "@/components/goes-with-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, useAppForm, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PhotosField, type PhotoScan } from "@/components/photos-field";
import { generateClothingName } from "@/lib/generate-clothing-name";
import { scanClothingImage } from "./_data/api";
import { useCreateClothing, useDeleteClothing, useEditClothing } from "./_data/mutations";
import { createClothingSchema, editClothingSchema } from "./_data/schemas";
import { colors, swatchFor } from "./constants";
import { ColorPicker } from "@/components/color-picker";
import { SizePicker } from "@/components/size-picker";
import { orderedPieces, ItemOrders, type CountWord, type OrderDraft } from "@/components/orders-field";
import { DEFAULT_SIZE_SYSTEM, hasOwnInseam } from "@/lib/sizes";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import type { ClothingWithImages, ItemImageInput } from "@/lib/item-images";
import { ArchivedFormField } from "@/components/places/place-fields";

/** "Scan a photo" in the create dialog: the LLM reads the piece's type, brand and color. */
const CLOTHING_SCAN: PhotoScan = {
	run: scanClothingImage,
	fields: ["type", "typeCategory", "brand", "color", "brandLine", "modifier"],
};

/**
 * Renders a <SelectItem> for the current value when it isn't part of the known
 * list — lets a freshly scanned (and not-yet-saved) brand/type show as selected.
 */
function options(known: string[], current?: string) {
	if (current && !known.includes(current)) return [current, ...known];
	return known;
}

export function CreateClothingDialog({ brands, types, render }: CreateClothingDialogProps) {
	const [open, setOpen] = useState(false);
	const createClothing = useCreateClothing();
	const isPending = createClothing.isPending;
	const form = useAppForm({
		schema: createClothingSchema,
		defaultValues: {
			type: null as string | null,
			typeCategory: undefined as ClothingCategory | undefined,
			brand: null as string | null,
			color: null as string | null,
			colorName: "" as string | null,
			colorHex: null as string | null,
			size: "" as string | null,
			inseam: null as number | null,
			notes: "" as string | null,
			acquiredAt: null as Date | null,
			archived: undefined as boolean | undefined,
			orders: [] as OrderDraft[],
			brandLine: undefined as string | undefined,
			modifier: undefined as string | undefined,
			quantity: 1 as number | undefined,
			images: [] as ItemImageInput[],
		},
	});
	// Opened from a photo ("Add from photo"): fill in what was read.
	useCapture("closet", (capture) => {
		fillFromCapture(form, capture);
		setOpen(true);
	});

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await createClothing.mutateAsync(data);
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
			<DialogTrigger render={render ?? <Button aria-label="Add clothing" className="max-sm:w-8 max-sm:px-0" />}>
				<Plus />
				<span className="max-sm:sr-only">Add clothing</span>
			</DialogTrigger>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
				<Form {...form}>
					<form onSubmit={onSubmit} className="flex flex-col gap-5">
						<DialogHeader>
							<DialogTitle>Add clothing</DialogTitle>
						</DialogHeader>
						<ClothingBody form={form} brands={brands} types={types} disabled={isPending} scan />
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

interface CreateClothingDialogProps {
	brands: Brand[];
	types: ClothingType[];
	/** A custom trigger (e.g. inside an empty state); defaults to the header button. */
	render?: React.ReactElement;
}

/**
 * Edit a piece. Controlled: the wardrobe opens it when a card is clicked, so one
 * dialog serves the whole grid. Delete lives here (bottom-left) rather than on
 * every card.
 */
export function EditClothingDialog({
	clothing,
	brands,
	types,
	open,
	onOpenChange,
}: {
	clothing: (ClothingWithImages & { orders?: ClothingOrder[] }) | null;
	brands: Brand[];
	types: ClothingType[];
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const editClothing = useEditClothing();
	const isPending = editClothing.isPending;
	const defaults = () => ({
		brandLine: clothing?.brandLine ?? undefined,
		color: (clothing?.color ?? null) as string | null,
		colorName: (clothing?.colorName ?? "") as string | null,
		colorHex: (clothing?.colorHex ?? null) as string | null,
		size: (clothing?.size ?? "") as string | null,
		inseam: (clothing?.inseam ?? null) as number | null,
		notes: (clothing?.notes ?? "") as string | null,
		acquiredAt: (clothing?.acquiredAt ?? null) as Date | null,
		archived: !!clothing?.archivedAt as boolean | undefined,
		orders: (clothing?.orders ?? []).map(({ retailer, orderNumber, orderedAt, quantity, packSize, unitPriceCents, listPriceCents, currency }) => ({
			retailer,
			orderNumber,
			orderedAt,
			quantity,
			packSize,
			unitPriceCents,
			listPriceCents,
			currency,
		})) as OrderDraft[],
		modifier: clothing?.modifier ?? undefined,
		quantity: (clothing?.quantity ?? 1) as number | undefined,
		images: (clothing?.images.map(({ key, label }) => ({ key, label })) ?? []) as ItemImageInput[],
		typeCategory: undefined as ClothingCategory | undefined,

		type: (clothing?.typeName ?? null) as string | null,
		brand: (clothing?.brandName ?? null) as string | null,
	});
	const form = useAppForm({
		schema: editClothingSchema,
		defaultValues: defaults(),
	});

	const onSubmit = form.handleSubmit(async (data) => {
		if (!clothing) return;
		try {
			// Orders are managed in the Orders app; saving the item leaves them be.
			await editClothing.mutateAsync({ id: clothing.id, input: { ...data, orders: undefined } });
			onOpenChange(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	});

	useEffect(() => {
		form.reset(defaults());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [clothing]);

	return (
		<Dialog
			open={open}
			onOpenChange={(newOpen) => {
				if (!newOpen) form.reset(defaults());
				onOpenChange(newOpen);
			}}
		>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
				<Form {...form}>
					<form onSubmit={onSubmit} className="flex flex-col gap-5">
						<DialogHeader className="gap-1 pr-8">
							<span className="text-eyebrow text-brand-ink">Edit piece</span>
							<DialogTitle>{clothing ? generateClothingName(clothing) : "Edit clothing"}</DialogTitle>
						</DialogHeader>
						<ClothingBody form={form} brands={brands} types={types} disabled={isPending} />
						{clothing && (
							<ItemOrders
								orders={clothing.orders ?? []}
								app="closet"
								itemId={clothing.id}
								unit={/sock/i.test(clothing.typeName ?? "") ? { one: "pair", many: "pairs" } : undefined}
							/>
						)}
						{clothing && <GoesWithField recordId={clothing.id} />}
						<DialogFooter className="sm:justify-between">
							{clothing && <DeleteClothingDialog clothing={clothing} onDeleted={() => onOpenChange(false)} />}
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
 * The redesigned dialog body: a large photo on one side and the
 * type/brand/color/brandLine/modifier/quantity fields in a compact
 * 2-column grid on the other. Stacks to a single column on narrow screens.
 */
function ClothingBody({
	form,
	brands,
	types,
	disabled,
	scan,
}: {
	form: AppForm<any>;
	brands: Brand[];
	types: ClothingType[];
	disabled: boolean;
	scan?: boolean;
}) {
	return (
		<div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
			<PhotosField form={form} disabled={disabled} scan={scan ? CLOTHING_SCAN : undefined} />
			<ClothingFields form={form} brands={brands} types={types} disabled={disabled} />
		</div>
	);
}

/** The shared type/brand/color/brandLine/modifier/quantity fields. */
function ClothingFields({ form, brands, types, disabled }: { form: AppForm<any>; brands: Brand[]; types: ClothingType[]; disabled: boolean }) {
	const typeNames = types.map((t) => t.name);
	const typeName = form.watch("type") as string | null;
	// Socks come in pairs; everything else is counted in pieces.
	const unit: CountWord = /sock/i.test(typeName ?? "") ? { one: "pair", many: "pairs" } : { one: "piece", many: "pieces" };
	const ordered = orderedPieces((form.watch("orders") as OrderDraft[] | undefined) ?? []);
	const quantity = form.watch("quantity") as number | undefined;
	const typeRow = types.find((t) => t.name === typeName);
	const sizeSystem = typeRow?.sizeSystem ?? DEFAULT_SIZE_SYSTEM;
	// A type typed in (not saved yet) has no row, only the category picked for it.
	const newTypeCategory = form.watch("typeCategory") as ClothingCategory | undefined;
	const typeCategory = typeRow?.category ?? newTypeCategory;
	const showInseam = hasOwnInseam(typeCategory, sizeSystem);
	const brandNames = brands.map((b) => b.name);
	return (
		<div className="grid min-w-0 flex-1 grid-cols-2 content-start gap-x-3 gap-y-4">
			<FormField
				control={form.control}
				name="type"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Type</FormLabel>
						<Select value={field.value ?? null} onValueChange={field.onChange} disabled={disabled}>
							<FormControl>
								<SelectTrigger className="w-full">
									<SelectValue placeholder="Pick a type" />
								</SelectTrigger>
							</FormControl>
							<SelectContent>
								{options(typeNames, field.value).map((type) => (
									<SelectItem key={type} value={type}>
										{type}
									</SelectItem>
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
						<Select value={field.value ?? null} onValueChange={field.onChange} disabled={disabled}>
							<FormControl>
								<SelectTrigger className="w-full">
									<SelectValue placeholder="Pick a brand" />
								</SelectTrigger>
							</FormControl>
							<SelectContent>
								{options(brandNames, field.value).map((brand) => (
									<SelectItem key={brand} value={brand}>
										{brand}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<FormMessage />
					</FormItem>
				)}
			/>
			<ColorwayField form={form} disabled={disabled} />
			<FormField
				control={form.control}
				name="color"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Color family</FormLabel>
						<Select value={field.value ?? null} onValueChange={field.onChange} disabled={disabled}>
							<FormControl>
								<SelectTrigger className="w-full">
									<SelectValue placeholder="Pick a color" />
								</SelectTrigger>
							</FormControl>
							<SelectContent>
								{options(colors, field.value).map((color) => (
									<SelectItem key={color} value={color}>
										{color}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<FormMessage />
					</FormItem>
				)}
			/>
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
						{ordered > 0 && ordered !== quantity && (
							// What's on hand can differ from what was bought (pairs worn out, given away).
							<p className="text-meta text-muted-foreground" data-testid="ordered-hint">
								{ordered} {ordered === 1 ? unit.one : unit.many} ordered.{" "}
								<button type="button" disabled={disabled} className="text-brand font-medium hover:underline" onClick={() => field.onChange(ordered)}>
									Use {ordered}
								</button>
							</p>
						)}
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="brandLine"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Brand line</FormLabel>
						<Input disabled={disabled} placeholder="Optional" {...field} value={field.value ?? ""} />
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="modifier"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Detail</FormLabel>
						<Input disabled={disabled} placeholder="e.g. short sleeve" {...field} value={field.value ?? ""} />
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="size"
				render={({ field }) => (
					<FormItem className="col-span-2 flex flex-col sm:col-span-1">
						<FormLabel>Size</FormLabel>
						<SizePicker typeSystem={sizeSystem} value={field.value || null} onValueChange={field.onChange} disabled={disabled} />
						<FormMessage />
					</FormItem>
				)}
			/>
			{showInseam && (
				<FormField
					control={form.control}
					name="inseam"
					render={({ field }) => (
						<FormItem className="flex flex-col">
							<FormLabel>Inseam</FormLabel>
							<InseamInput disabled={disabled} inches={(field.value ?? null) as number | null} onChange={field.onChange} />
							<FormMessage />
						</FormItem>
					)}
				/>
			)}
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
					<FormItem className="col-span-2 flex flex-col">
						<FormLabel>Notes</FormLabel>
						<Textarea disabled={disabled} placeholder="Fit, care, where it's from…" {...field} value={field.value ?? ""} />
						<FormMessage />
					</FormItem>
				)}
			/>
			<ArchivedFormField form={form} disabled={disabled} className="col-span-2" />
		</div>
	);
}

/** Inches typed freely ("5", "8.5"); stored as a number, cleared when empty. */
function InseamInput({ inches, onChange, disabled }: { inches: number | null; onChange: (inches: number | null) => void; disabled: boolean }) {
	const shown = inches == null ? "" : String(inches);
	const [draft, setDraft] = useState(shown);
	const [synced, setSynced] = useState(inches);
	if (synced !== inches) {
		setSynced(inches);
		setDraft(shown);
	}
	return (
		<InputGroup>
			<InputGroupInput
				aria-label="Inseam in inches"
				inputMode="decimal"
				placeholder="e.g. 7"
				disabled={disabled}
				value={draft}
				onChange={(e) => {
					setDraft(e.target.value);
					const v = e.target.value.replace(/["\s]|in(ches)?$/gi, "");
					if (!v) onChange(null);
					else if (/^\d{1,2}(\.\d)?$/.test(v)) {
						const next = Number(v);
						setSynced(next);
						onChange(next);
					}
				}}
				onBlur={() => setDraft(shown)}
			/>
			<InputGroupAddon align="inline-end">
				<InputGroupText>in</InputGroupText>
			</InputGroupAddon>
		</InputGroup>
	);
}

/**
 * The piece's specific colorway or style as the maker sells it, with its exact
 * shade from the shared color picker (eyedropped from the piece's photos).
 */
function ColorwayField({ form, disabled }: { form: AppForm<any>; disabled: boolean }) {
	const hex = form.watch("colorHex") as string | null;
	const family = form.watch("color") as string | null;
	const images = (form.watch("images") as ItemImageInput[] | undefined) ?? [];
	return (
		<FormField
			control={form.control}
			name="colorName"
			render={({ field }) => (
				<FormItem className="col-span-2 flex flex-col">
					<FormLabel>Colorway or style</FormLabel>
					<div className="flex items-center gap-2">
						<ColorPicker
							value={hex}
							onChange={(next) => form.setValue("colorHex", next)}
							imageKeys={images.map((img) => img.key)}
							fallback={swatchFor(family)}
							disabled={disabled}
						/>
						<Input disabled={disabled} placeholder="As on the tag, e.g. Heathered Core Ultra Light Gray" {...field} value={field.value ?? ""} />
					</div>
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}

export function DeleteClothingDialog({ clothing, onDeleted }: { clothing: ClothingWithImages; onDeleted?: () => void }) {
	const [open, setOpen] = useState(false);
	const deleteClothing = useDeleteClothing();
	const isPending = deleteClothing.isPending;
	const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		e.stopPropagation();
		try {
			await deleteClothing.mutateAsync(clothing.id);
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
					<DialogTitle>Delete {generateClothingName(clothing)}?</DialogTitle>
					<DialogDescription>It comes out of your closet and off any outfits and trips that use it.</DialogDescription>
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
