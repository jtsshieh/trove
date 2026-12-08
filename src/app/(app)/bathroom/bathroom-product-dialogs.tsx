"use client";

import { useQuery } from "@tanstack/react-query";
import { ImagePlus, Loader2, Plus, Trash, X } from "lucide-react";
import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { BathroomForm, BathroomNature } from "@/generated/prisma/enums";

import { ImageEditorDialog } from "@/components/image-editor-dialog";
import { PhotosField, type PhotoScan } from "@/components/photos-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, useAppForm, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Segmented } from "@/components/segmented";
import { brandsQueryOptions } from "@/app/(app)/closet/clothing/brands/_data/queries";
import { uploadImageFile } from "@/lib/image-pipeline";
import { imageSrc } from "@/lib/images";
import type { ItemImageInput } from "@/lib/item-images";
import { generateBathroomName } from "@/lib/generate-bathroom-name";
import { formatVolume, parseVolumeInput, type VolumeUnitKey } from "@/lib/units";

import type { BathroomProductWithVariants, BathroomVariantWithStock } from "./_data/api";
import { scanBathroomImage } from "./_data/api";
import {
	useAddBathroomVariant,
	useCreateBathroomProduct,
	useDeleteBathroomProduct,
	useDeleteBathroomVariant,
	useEditBathroomProduct,
	useEditBathroomVariant,
} from "./_data/mutations";
import { bathroomTypesQueryOptions } from "./_data/queries";
import { NATURE } from "./_components/stock-ui";
import { createBathroomProductSchema, editBathroomProductSchema } from "./_data/schemas";

interface VariantDraft {
	label: string;
	capacityMl: number | null;
	weightG?: number | null;
	count?: number | null;
	imageKey: string | null;
}

/** "Scan a photo" in the create dialog: the LLM reads the name, nature, form, type and brand. */
const BATHROOM_SCAN: PhotoScan = { run: scanBathroomImage, fields: ["name", "line", "scent", "nature", "form", "type", "brand"] };

/** A product's photos as the form edits them. */
const productImages = (product: BathroomProductWithVariants): ItemImageInput[] => product.images.map(({ key, label }) => ({ key, label }));

/**
 * Add a product. A stock tab passes its own nature, so the dialog opens already
 * set to it and its button says what it adds ("Add consumable").
 */
export function CreateBathroomProductDialog({ nature, label = "Add product" }: { nature?: BathroomNature; label?: string } = {}) {
	const [open, setOpen] = useState(false);
	const createProduct = useCreateBathroomProduct();
	const isPending = createProduct.isPending;
	const [variants, setVariants] = useState<VariantDraft[]>([{ label: "", capacityMl: null, imageKey: null }]);
	const form = useAppForm({
		schema: createBathroomProductSchema,
		defaultValues: {
			name: "",
			line: "",
			scent: "",
			nature: (nature ?? null) as BathroomNature | null,
			form: null as BathroomForm | null,
			notes: "",
			type: "",
			brand: "",
			images: [] as ItemImageInput[],
			variants: [],
		},
	});

	const reset = () => {
		form.reset();
		setVariants([{ label: "", capacityMl: null, imageKey: null }]);
	};

	const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const values = form.getValues();
		if (!values.nature) {
			toast.error("Pick consumable, appliance or launderable");
			return;
		}
		// Only consumables carry a volume; for the rest a variant is just a label.
		const hasVolume = values.nature === "Consumable";
		const cleaned = variants
			.map((v) => ({
				label: v.label.trim() || null,
				capacityMl: hasVolume ? v.capacityMl : null,
				weightG: hasVolume ? (v.weightG ?? null) : null,
				count: v.count ?? null,
				imageKey: v.imageKey,
			}))
			// A product needs at least one variant; drop fully-empty trailing rows.
			.filter((v, i) => i === 0 || v.label || v.capacityMl != null || v.weightG != null || v.count != null || v.imageKey);
		try {
			await createProduct.mutateAsync({
				name: values.name,
				line: values.line || null,
				scent: values.scent || null,
				nature: values.nature,
				form: values.nature === "Consumable" ? values.form : null,
				notes: values.notes || null,
				type: values.type || null,
				brand: values.brand || null,
				images: values.images,
				variants: cleaned,
			});
			reset();
			setOpen(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) reset();
				setOpen(next);
			}}
		>
			<DialogTrigger render={<Button />}>
				<Plus />
				{label}
			</DialogTrigger>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<Form {...form}>
					<form onSubmit={onSubmit} className="space-y-5">
						<DialogHeader>
							<DialogTitle>{label}</DialogTitle>
						</DialogHeader>
						<ProductBody form={form} disabled={isPending} variants={variants} setVariants={setVariants} scan />
						<DialogFooter>
							<Button type="submit" loading={isPending}>
								{label}
							</Button>
						</DialogFooter>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}

/**
 * Edit a product. One controlled dialog serves the whole catalog: clicking a tile
 * opens it, as in the wardrobe. Delete lives here (bottom-left) rather than on
 * every tile.
 */
export function EditBathroomProductDialog({
	product,
	open,
	onOpenChange,
}: {
	product: BathroomProductWithVariants | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	return (
		<Dialog open={open && !!product} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				{product && <EditProductForm key={product.id} product={product} onDone={() => onOpenChange(false)} />}
			</DialogContent>
		</Dialog>
	);
}

function EditProductForm({ product, onDone }: { product: BathroomProductWithVariants; onDone: () => void }) {
	const editProduct = useEditBathroomProduct();
	const isPending = editProduct.isPending;
	const values = () => ({
		name: product.name,
		line: product.line ?? "",
		scent: product.scent ?? "",
		nature: product.nature as BathroomNature | null,
		form: product.form as BathroomForm | null,
		notes: product.notes ?? "",
		type: product.typeName ?? "",
		brand: product.brandName ?? "",
		images: productImages(product),
	});
	const form = useAppForm({ schema: editBathroomProductSchema, defaultValues: values() });

	useEffect(() => {
		form.reset(values());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [product.name, product.line, product.scent, product.nature, product.form, product.notes, product.typeName, product.brandName, product.images]);

	const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const v = form.getValues();
		try {
			await editProduct.mutateAsync({
				id: product.id,
				input: {
					name: v.name,
					line: v.line || null,
					scent: v.scent || null,
					nature: v.nature ?? undefined,
					form: v.nature === "Consumable" ? v.form : null,
					notes: v.notes || null,
					type: v.type || null,
					brand: v.brand || null,
					images: v.images,
				},
			});
			onDone();
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	};

	return (
		<Form {...form}>
			<form onSubmit={onSubmit} className="space-y-5">
				<DialogHeader>
					<DialogTitle>Edit {generateBathroomName(product)}</DialogTitle>
				</DialogHeader>
				<ProductBody form={form} disabled={isPending} />
				<VariantManager product={product} disabled={isPending} />
				<DialogFooter className="sm:justify-between">
					<DeleteBathroomProductDialog product={product} onDeleted={onDone} />
					<Button type="submit" loading={isPending}>
						Save
					</Button>
				</DialogFooter>
			</form>
		</Form>
	);
}

function ProductBody({
	form,
	disabled,
	variants,
	setVariants,
	scan,
}: {
	form: AppForm<any>;
	disabled: boolean;
	variants?: VariantDraft[];
	setVariants?: (next: VariantDraft[]) => void;
	scan?: boolean;
}) {
	const nature = form.watch("nature") as BathroomNature | null;
	return (
		<div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
			<PhotosField form={form} disabled={disabled} scan={scan ? BATHROOM_SCAN : undefined} />
			<div className="flex min-w-0 flex-1 flex-col gap-4">
				<NatureField form={form} disabled={disabled} />
				<FormField
					control={form.control}
					name="name"
					render={({ field }) => (
						<FormItem className="flex flex-col">
							<FormLabel>What it is</FormLabel>
							<Input disabled={disabled} placeholder="e.g. Face Moisturizer" {...field} />
							<FormMessage />
						</FormItem>
					)}
				/>
				<BrandField form={form} disabled={disabled} />
				<div className="grid gap-4 sm:grid-cols-2">
					<FormField
						control={form.control}
						name="line"
						render={({ field }) => (
							<FormItem className="flex flex-col">
								<FormLabel>Product line</FormLabel>
								<Input disabled={disabled} placeholder="e.g. Toleriane Double Repair" {...field} value={field.value ?? ""} />
								<FormMessage />
							</FormItem>
						)}
					/>
					<FormField
						control={form.control}
						name="scent"
						render={({ field }) => (
							<FormItem className="flex flex-col">
								<FormLabel>Scent or formula</FormLabel>
								<Input disabled={disabled} placeholder="e.g. Sea Salt & Cedar" {...field} value={field.value ?? ""} />
								<FormMessage />
							</FormItem>
						)}
					/>
				</div>
				{nature === "Consumable" && (
					<FormField
						control={form.control}
						name="form"
						render={({ field }) => (
							<FormItem className="flex flex-col">
								<FormLabel>Form</FormLabel>
								<Select
									value={field.value ?? null}
									onValueChange={field.onChange}
									disabled={disabled}
									items={Object.keys(BathroomForm).map((value) => ({
										value,
										label: value,
									}))}
								>
									<FormControl>
										<SelectTrigger className="w-full">
											<SelectValue placeholder="Liquid, gel, powder…" />
										</SelectTrigger>
									</FormControl>
									<SelectContent>
										{Object.keys(BathroomForm).map((value) => (
											<SelectItem key={value} value={value}>
												{value}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								<FormMessage />
							</FormItem>
						)}
					/>
				)}
				<TypeField form={form} disabled={disabled} />
				<FormField
					control={form.control}
					name="notes"
					render={({ field }) => (
						<FormItem className="flex flex-col">
							<FormLabel>Notes</FormLabel>
							<Textarea disabled={disabled} placeholder="Anything worth remembering" {...field} value={field.value ?? ""} />
							<FormMessage />
						</FormItem>
					)}
				/>
				{variants && setVariants && (
					<VariantEditor
						variants={variants}
						setVariants={setVariants}
						disabled={disabled}
						// Only consumables have a measurable volume; appliances and
						// launderables treat a variant as just a label/size.
						showVolume={nature === "Consumable"}
					/>
				)}
			</div>
		</div>
	);
}

function NatureField({ form, disabled }: { form: AppForm<any>; disabled: boolean }) {
	return (
		<FormField
			control={form.control}
			name="nature"
			render={({ field }) => (
				<FormItem className="flex flex-col">
					<FormLabel>Kind</FormLabel>
					<Segmented<BathroomNature | "">
						label="Kind"
						value={field.value ?? ""}
						onValueChange={(value) => !disabled && value && field.onChange(value)}
						className="flex w-full *:min-w-0 *:flex-1 *:justify-center max-sm:*:px-1 max-sm:[&_svg]:hidden"
						options={Object.values(BathroomNature).map((value) => {
							const Icon = NATURE[value].icon;
							return { value, label: value, icon: <Icon /> };
						})}
					/>
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}

/** Free-form per-user type, backed by a datalist of the user's existing types. */
function TypeField({ form, disabled }: { form: AppForm<any>; disabled: boolean }) {
	const listId = useId();
	const { data: types } = useQuery(bathroomTypesQueryOptions);
	return (
		<FormField
			control={form.control}
			name="type"
			render={({ field }) => (
				<FormItem className="flex flex-col">
					<FormLabel>Type</FormLabel>
					<Input disabled={disabled} placeholder="e.g. Shampoo" list={listId} {...field} value={field.value ?? ""} />
					<datalist id={listId}>
						{types?.map((type) => (
							<option key={type.id} value={type.name}>
								{type.name}
							</option>
						))}
					</datalist>
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}

/** Free-form per-user brand, datalist filtered to brands in the Bathroom domain. */
function BrandField({ form, disabled }: { form: AppForm<any>; disabled: boolean }) {
	const listId = useId();
	const { data: brands } = useQuery(brandsQueryOptions);
	const bathroomBrands = (brands ?? []).filter((brand) => brand.inBathroom);
	return (
		<FormField
			control={form.control}
			name="brand"
			render={({ field }) => (
				<FormItem className="flex flex-col">
					<FormLabel>Brand</FormLabel>
					<Input disabled={disabled} placeholder="e.g. Aesop" list={listId} {...field} value={field.value ?? ""} />
					<datalist id={listId}>
						{bathroomBrands.map((brand) => (
							<option key={brand.id} value={brand.name}>
								{brand.name}
							</option>
						))}
					</datalist>
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}

/** Repeatable variant editor: each row is a label + a mL/oz volume field. */
function VariantEditor({
	variants,
	setVariants,
	disabled,
	showVolume,
}: {
	variants: VariantDraft[];
	setVariants: (next: VariantDraft[]) => void;
	disabled: boolean;
	showVolume: boolean;
}) {
	const update = (index: number, patch: Partial<VariantDraft>) => {
		setVariants(variants.map((v, i) => (i === index ? { ...v, ...patch } : v)));
	};

	return (
		<div className="flex flex-col gap-2">
			<Label>Variants</Label>
			<div className="flex flex-col gap-2">
				{variants.map((variant, index) => (
					<div key={index} className="flex flex-wrap items-end gap-2 rounded-[12px] bg-black/[0.025] p-2 shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.06)]">
						<VariantImageButton value={variant.imageKey} disabled={disabled} onChange={(key) => update(index, { imageKey: key })} />
						<div className="flex min-w-32 flex-1 flex-col gap-1">
							<Label className="text-meta text-muted-foreground">Label</Label>
							<Input
								disabled={disabled}
								placeholder="e.g. Travel size"
								value={variant.label}
								onChange={(event) => update(index, { label: event.target.value })}
							/>
						</div>
						{showVolume && <VolumeField value={variant.capacityMl} disabled={disabled} onChange={(ml) => update(index, { capacityMl: ml })} />}
						{showVolume && (
							<NumberField label="Weight (g)" value={variant.weightG ?? null} disabled={disabled} onCommit={(n) => update(index, { weightG: n })} />
						)}
						<NumberField label="Count" integer value={variant.count ?? null} disabled={disabled} onCommit={(n) => update(index, { count: n })} />
						{variants.length > 1 && (
							<Button
								type="button"
								size="icon"
								variant="ghost"
								disabled={disabled}
								onClick={() => setVariants(variants.filter((_, i) => i !== index))}
								aria-label="Remove variant"
							>
								<X />
							</Button>
						)}
					</div>
				))}
			</div>
			<Button
				type="button"
				size="sm"
				variant="outline"
				disabled={disabled}
				onClick={() => setVariants([...variants, { label: "", capacityMl: null, imageKey: null }])}
			>
				<Plus /> Add variant
			</Button>
		</div>
	);
}

/**
 * Compact per-variant photo control: a thumbnail that uploads on click, opens the
 * image editor to refine, and can be cleared. Used by both the create-time draft
 * VariantEditor and the edit dialog's live VariantManager.
 */
function VariantImageButton({ value, onChange, disabled }: { value: string | null | undefined; onChange: (key: string | null) => void; disabled?: boolean }) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [file, setFile] = useState<File | null>(null);
	const [busy, setBusy] = useState(false);
	const [editing, setEditing] = useState(false);

	async function upload(toUpload: File) {
		setBusy(true);
		try {
			onChange(await uploadImageFile(toUpload));
		} catch {
			toast.error("Upload failed");
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="flex flex-col gap-1">
			<Label className="text-meta text-muted-foreground">Photo</Label>
			<div className="app-glyph text-brand relative size-14 shrink-0 overflow-hidden rounded-[11px]">
				<button
					type="button"
					disabled={disabled || busy}
					onClick={() => (value || file ? setEditing(true) : inputRef.current?.click())}
					aria-label={value ? "Edit variant photo" : "Add variant photo"}
					className="size-full"
				>
					{value ? (
						// eslint-disable-next-line @next/next/no-img-element
						<img src={imageSrc(value)} alt="" className="size-full object-cover" />
					) : (
						<ImagePlus className="m-auto size-5 opacity-70" />
					)}
				</button>
				{busy && (
					<div className="bg-background/60 absolute inset-0 grid place-content-center">
						<Loader2 className="size-4 animate-spin" />
					</div>
				)}
				{value && !busy && (
					<button
						type="button"
						onClick={() => {
							onChange(null);
							setFile(null);
						}}
						disabled={disabled}
						aria-label="Remove variant photo"
						className="bg-background/90 hover:bg-background absolute top-0.5 right-0.5 rounded-full p-0.5 shadow-sm"
					>
						<X className="size-3" />
					</button>
				)}
			</div>
			<input
				ref={inputRef}
				type="file"
				accept="image/*"
				capture="environment"
				className="hidden"
				onChange={(event) => {
					const selected = event.target.files?.[0];
					if (selected) {
						setFile(selected);
						void upload(selected);
					}
					event.target.value = "";
				}}
			/>
			<ImageEditorDialog
				open={editing}
				onOpenChange={setEditing}
				file={file}
				src={!file && value ? imageSrc(value) : null}
				onApply={(edited) => {
					setFile(edited);
					void upload(edited);
				}}
			/>
		</div>
	);
}

/**
 * Live variant manager for the edit dialog: lists the product's persisted variants
 * with inline label, volume (consumables only), and photo — each saved immediately —
 * plus add/remove. The create dialog uses the draft VariantEditor above instead.
 */
function VariantManager({ product, disabled }: { product: BathroomProductWithVariants; disabled: boolean }) {
	const addVariant = useAddBathroomVariant();
	const showVolume = product.nature === "Consumable";

	return (
		<div className="flex flex-col gap-2 border-t pt-4">
			<Label>Variants</Label>
			<ul className="flex flex-col gap-2">
				{product.variants.map((variant) => (
					<VariantManagerRow key={variant.id} product={product} variant={variant} showVolume={showVolume} disabled={disabled} />
				))}
			</ul>
			<div>
				<Button
					type="button"
					size="sm"
					variant="outline"
					loading={addVariant.isPending}
					disabled={disabled}
					onClick={() => addVariant.mutate({ productId: product.id, input: {} })}
				>
					<Plus /> Add variant
				</Button>
			</div>
		</div>
	);
}

function VariantManagerRow({
	product,
	variant,
	showVolume,
	disabled,
}: {
	product: BathroomProductWithVariants;
	variant: BathroomVariantWithStock;
	showVolume: boolean;
	disabled: boolean;
}) {
	const editVariant = useEditBathroomVariant();
	const [label, setLabel] = useState(variant.label ?? "");

	const save = (input: { label?: string | null; capacityMl?: number | null; weightG?: number | null; count?: number | null; imageKey?: string | null }) =>
		editVariant.mutate({ id: variant.id, input });

	return (
		<li className="flex flex-wrap items-end gap-2 rounded-[12px] bg-black/[0.025] p-2 shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.06)]">
			<VariantImageButton value={variant.imageKey} disabled={disabled} onChange={(key) => save({ imageKey: key })} />
			<div className="flex min-w-32 flex-1 flex-col gap-1">
				<Label className="text-meta text-muted-foreground">Label</Label>
				<Input
					disabled={disabled}
					placeholder="e.g. Travel size"
					value={label}
					onChange={(event) => setLabel(event.target.value)}
					onBlur={() => {
						const next = label.trim() || null;
						if (next !== (variant.label ?? null)) save({ label: next });
					}}
				/>
			</div>
			{showVolume && (
				<VolumeField
					value={variant.capacityMl}
					disabled={disabled}
					onChange={() => {}}
					onCommit={(ml) => {
						if (ml !== variant.capacityMl) save({ capacityMl: ml });
					}}
				/>
			)}
			{showVolume && (
				<NumberField label="Weight (g)" value={variant.weightG} disabled={disabled} onCommit={(n) => n !== variant.weightG && save({ weightG: n })} />
			)}
			<NumberField label="Count" integer value={variant.count} disabled={disabled} onCommit={(n) => n !== variant.count && save({ count: n })} />
			{product.variants.length > 1 && (
				<DeleteBathroomVariantDialog variant={variant} label={[generateBathroomName(product), variant.label].filter(Boolean).join(" · ")} />
			)}
		</li>
	);
}

/** A small number input (net weight in grams, pieces in a pack), committed on blur. */
function NumberField({
	label,
	value,
	disabled,
	integer,
	onCommit,
}: {
	label: string;
	value: number | null;
	disabled: boolean;
	integer?: boolean;
	onCommit: (n: number | null) => void;
}) {
	const [raw, setRaw] = useState(value == null ? "" : String(value));
	const [shown, setShown] = useState(value);
	if (shown !== value) {
		setShown(value);
		setRaw(value == null ? "" : String(value));
	}
	const parse = (text: string) => {
		const n = integer ? parseInt(text, 10) : parseFloat(text);
		return Number.isFinite(n) && n > 0 ? n : null;
	};
	return (
		<div className="flex w-24 flex-col gap-1">
			<Label className="text-meta text-muted-foreground">{label}</Label>
			<Input
				type="number"
				min={0}
				step={integer ? 1 : "any"}
				disabled={disabled}
				value={raw}
				onChange={(event) => setRaw(event.target.value)}
				onBlur={() => onCommit(parse(raw))}
			/>
		</div>
	);
}

/**
 * A capacity input with a mL/oz unit toggle. The canonical value is always stored as
 * milliliters (via `parseVolumeInput`); switching units re-renders the same canonical
 * value formatted for the chosen unit, so toggling never loses precision.
 */
function VolumeField({
	value,
	disabled,
	onChange,
	onCommit,
}: {
	value: number | null;
	disabled: boolean;
	onChange: (ml: number | null) => void;
	// Optional: fired on blur with the final value, for live-saving editors.
	onCommit?: (ml: number | null) => void;
}) {
	const [unit, setUnit] = useState<VolumeUnitKey>("Milliliters");
	const [raw, setRaw] = useState("");

	// Reflect the canonical mL into the displayed field for the active unit.
	const [shown, setShown] = useState<{ unit: VolumeUnitKey; value: number | null } | null>(null);
	if (shown?.unit !== unit || shown.value !== value) {
		setShown({ unit, value });
		setRaw(value == null ? "" : formatVolume(value, unit).replace(/ (mL|fl oz)$/, ""));
	}

	return (
		<div className="flex w-44 flex-col gap-1">
			<Label className="text-meta text-muted-foreground">Capacity</Label>
			<div className="flex gap-1">
				<Input
					type="number"
					min={0}
					step="any"
					disabled={disabled}
					placeholder="Size"
					value={raw}
					onChange={(event) => {
						setRaw(event.target.value);
						onChange(event.target.value === "" ? null : parseVolumeInput(event.target.value, unit));
					}}
					onBlur={onCommit ? () => onCommit(raw === "" ? null : parseVolumeInput(raw, unit)) : undefined}
				/>
				<Select
					value={unit}
					onValueChange={(next) => next && setUnit(next as VolumeUnitKey)}
					disabled={disabled}
					// SelectItem values are the canonical unit keys but the labels are the
					// short "mL"/"fl oz" — pass `items` so the trigger shows the label, not
					// the raw key.
					items={[
						{ value: "Milliliters", label: "mL" },
						{ value: "FluidOunces", label: "fl oz" },
					]}
				>
					<SelectTrigger className="w-24 shrink-0">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="Milliliters">mL</SelectItem>
						<SelectItem value="FluidOunces">fl oz</SelectItem>
					</SelectContent>
				</Select>
			</div>
		</div>
	);
}

export function DeleteBathroomProductDialog({ product, onDeleted }: { product: BathroomProductWithVariants; onDeleted?: () => void }) {
	const [open, setOpen] = useState(false);
	const deleteProduct = useDeleteBathroomProduct();
	const isPending = deleteProduct.isPending;
	const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		// The dialog sits inside the edit form: keep its submit from saving that too.
		e.stopPropagation();
		try {
			await deleteProduct.mutateAsync(product.id);
			setOpen(false);
			onDeleted?.();
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger render={<Button type="button" variant="destructive" />}>
				<Trash /> Delete
			</DialogTrigger>
			<DialogContent render={<form onSubmit={onSubmit} />}>
				<DialogHeader>
					<DialogTitle>Delete {generateBathroomName(product)}?</DialogTitle>
					<DialogDescription>Its variants and stock history go with it. This can’t be undone.</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button
						onClick={(e) => {
							e.preventDefault();
							setOpen(false);
						}}
						variant="secondary"
						disabled={isPending}
					>
						Cancel
					</Button>
					<Button type="submit" variant="destructive" loading={isPending}>
						Delete
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

export function DeleteBathroomVariantDialog({ variant, label }: { variant: BathroomVariantWithStock; label: string }) {
	const [open, setOpen] = useState(false);
	const deleteVariant = useDeleteBathroomVariant();
	const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		try {
			await deleteVariant.mutateAsync(variant.id);
			setOpen(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger render={<Button size="icon-sm" variant="ghost" aria-label="Delete variant" />}>
				<Trash />
			</DialogTrigger>
			<DialogContent render={<form onSubmit={onSubmit} />}>
				<DialogHeader>
					<DialogTitle>Delete {label}?</DialogTitle>
					<DialogDescription>Its stock history goes with it. This can’t be undone.</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button
						onClick={(event) => {
							event.preventDefault();
							setOpen(false);
						}}
						variant="secondary"
						disabled={deleteVariant.isPending}
					>
						Cancel
					</Button>
					<Button type="submit" variant="destructive" loading={deleteVariant.isPending}>
						Delete
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
