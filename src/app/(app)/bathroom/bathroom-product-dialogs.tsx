"use client";

import { ItemPlaceLine } from "@/components/places/item-place-line";
import { useQuery } from "@tanstack/react-query";
import { ImagePlus, Loader2, Plus, Trash, X } from "lucide-react";
import { Children, FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { BathroomForm, ItemNature } from "@/generated/prisma/enums";

import { ImageEditorDialog } from "@/components/image-editor-dialog";
import { PhotosField, type PhotoScan } from "@/components/photos-field";
import { ArchivedCheckbox } from "@/components/places/place-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage, useAppForm, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Segmented } from "@/components/segmented";
import { brandsQueryOptions } from "@/app/(app)/closet/clothing/brands/_data/queries";
import { ProductOrders } from "@/app/(app)/orders/_components/product-orders";
import { uploadImageFile } from "@/lib/image-pipeline";
import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";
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
import { bathroomProductsQueryOptions, bathroomTypesQueryOptions } from "./_data/queries";
import { StockLine } from "./_components/stock-line";
import { NATURE } from "./_components/stock-ui";
import { createBathroomProductSchema, editBathroomProductSchema } from "./_data/schemas";
import type { EditVariantInput } from "@/lib/domains/supplies/schemas";

interface VariantDraft {
	label: string;
	capacityMl: number | null;
	weightG?: number | null;
	count?: number | null;
	imageKey: string | null;
	isRefill?: boolean;
}

/** "Scan a photo" in the create dialog: the LLM reads the name, nature, form, type and brand. */
const BATHROOM_SCAN: PhotoScan = { run: scanBathroomImage, fields: ["name", "line", "scent", "nature", "form", "type", "brand"] };

/** A product's photos as the form edits them. */
const productImages = (product: BathroomProductWithVariants): ItemImageInput[] => product.images.map(({ key, label }) => ({ key, label }));

/** Add a product to the catalog. */
export function CreateBathroomProductDialog({ defaultType }: { defaultType?: string }) {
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
			nature: null as ItemNature | null,
			form: null as BathroomForm | null,
			notes: "",
			sizeUnit: null as VolumeUnitKey | null,
			type: defaultType ?? "",
			brand: "",
			images: [] as ItemImageInput[],
			forId: null as string | null,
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
		const main = variants[0];
		if (hasVolume && main && main.capacityMl == null && main.weightG == null && main.count == null) {
			toast.error("Add the size you have");
			return;
		}
		const cleaned = variants
			.map((v, i) => ({
				// The default size is the product itself: no name, no photo of its own.
				label: i === 0 ? null : v.label.trim() || null,
				capacityMl: hasVolume ? v.capacityMl : null,
				weightG: hasVolume ? (v.weightG ?? null) : null,
				count: v.count ?? null,
				imageKey: i === 0 ? null : v.imageKey,
				// Only another size of a consumable can be a refill for the bottle.
				isRefill: i > 0 && hasVolume && !!v.isRefill,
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
				forId: values.forId ?? null,
				sizeUnit: values.nature === "Consumable" ? values.sizeUnit : null,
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
				Add product
			</DialogTrigger>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<Form {...form}>
					<form onSubmit={onSubmit} className="space-y-5">
						<DialogHeader>
							<DialogTitle>Add product</DialogTitle>
						</DialogHeader>
						<ProductBody form={form} disabled={isPending} variants={variants} setVariants={setVariants} scan />
						<DialogFooter>
							<Button type="submit" loading={isPending}>
								Add product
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
		nature: product.nature as ItemNature | null,
		form: product.form as BathroomForm | null,
		notes: product.notes ?? "",
		type: product.typeName ?? "",
		brand: product.brandName ?? "",
		images: productImages(product),
		archived: !!product.archivedAt,
		forId: product.forId ?? null,
		sizeUnit: (product.sizeUnit ?? null) as VolumeUnitKey | null,
	});
	const form = useAppForm({ schema: editBathroomProductSchema, defaultValues: values() });

	useEffect(() => {
		form.reset(values());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [
		product.name,
		product.sizeUnit,
		product.line,
		product.scent,
		product.nature,
		product.form,
		product.notes,
		product.typeName,
		product.brandName,
		product.images,
		product.archivedAt,
		product.forId,
	]);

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
					archived: v.archived,
					forId: v.forId ?? null,
					sizeUnit: v.nature === "Consumable" ? v.sizeUnit : null,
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
					{product.nature === "Durable" ? <ItemPlaceLine itemId={product.id} /> : <StockLine product={product} />}
				</DialogHeader>
				<ProductBody form={form} disabled={isPending} archivable selfId={product.id} />
				{!!product.accessories?.length && (
					<p className="text-meta text-muted-foreground" data-testid="goes-with-list">
						Goes with it: {product.accessories.map((a) => generateBathroomName(a)).join(", ")}
					</p>
				)}
				<VariantManager product={product} disabled={isPending} />
				<ProductOrders productId={product.id} />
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
	archivable,
	selfId,
}: {
	/** Edit only: the product being edited, left out of "Goes with". */
	selfId?: string;
	form: AppForm<any>;
	disabled: boolean;
	variants?: VariantDraft[];
	setVariants?: (next: VariantDraft[]) => void;
	scan?: boolean;
	/** Edit only: offer "Archived" for products the user no longer has. */
	archivable?: boolean;
}) {
	const nature = form.watch("nature") as ItemNature | null;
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
				{/* Consumables get used up rather than kept somewhere. */}
				<GoesWithField form={form} disabled={disabled} selfId={selfId} />
				{nature === "Consumable" && (
					<FormField
						control={form.control}
						name="sizeUnit"
						render={({ field }) => (
							<FormItem className="flex flex-row items-center justify-between gap-3">
								<span className="flex min-w-0 flex-col">
									<FormLabel>Sizes in</FormLabel>
									<span className="text-meta text-muted-foreground">For a bottle labeled in the other unit, like a 16 fl oz solution.</span>
								</span>
								<Segmented
									label="Sizes in"
									value={(field.value as string | null) ?? "default"}
									onValueChange={(v) => field.onChange(v === "default" ? null : v)}
									options={[
										{ value: "default", label: "My setting" },
										{ value: "Milliliters", label: "mL" },
										{ value: "FluidOunces", label: "fl oz" },
									]}
								/>
							</FormItem>
						)}
					/>
				)}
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
				{archivable && nature && (
					<FormField
						control={form.control}
						name="archived"
						render={({ field }) => (
							<ArchivedCheckbox
								checked={!!field.value}
								onCheckedChange={field.onChange}
								disabled={disabled}
								// A supply you've stopped buying: it's out of mind, not out of the house.
								description={
									nature === "Consumable"
										? "You no longer buy or use it. Its orders and prices stay on record, but it leaves Stock, the board and the catalog."
										: undefined
								}
							/>
						)}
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
					<Segmented<ItemNature | "">
						label="Kind"
						value={field.value ?? ""}
						onValueChange={(value) => !disabled && value && field.onChange(value)}
						className="flex w-full *:min-w-0 *:flex-1 *:justify-center max-sm:*:px-1 max-sm:[&_svg]:hidden"
						options={Object.values(ItemNature).map((value) => {
							const Icon = NATURE[value].icon;
							return { value, label: NATURE[value].label, icon: <Icon /> };
						})}
					/>
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}

const NO_PRODUCT = "__none";

/** The product this goes with: a toothbrush, for its travel case or charging dock. */
function GoesWithField({ form, disabled, selfId }: { form: AppForm<any>; disabled: boolean; selfId?: string }) {
	const { data: products = [] } = useQuery(bathroomProductsQueryOptions);
	// Only a top-level product can be gone with, so links stay one level deep.
	const options = products.filter((p) => p.id !== selfId && !p.forId).map((p) => ({ value: p.id, label: generateBathroomName(p) }));
	const items = [{ value: NO_PRODUCT, label: "Nothing" }, ...options];
	return (
		<FormField
			control={form.control}
			name="forId"
			render={({ field }) => (
				<FormItem className="flex flex-col">
					<FormLabel>Goes with</FormLabel>
					<Select value={field.value ?? NO_PRODUCT} onValueChange={(v) => field.onChange(!v || v === NO_PRODUCT ? null : v)} disabled={disabled} items={items}>
						<FormControl>
							<SelectTrigger className="w-full">
								<SelectValue placeholder="Nothing" />
							</SelectTrigger>
						</FormControl>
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
					{/* A new type files under Other until it's given a category. */}
					{types && field.value?.trim() && !types.some((t) => t.name === field.value) && (
						<FormDescription>New type: it goes under Other. Pick its category in Product types.</FormDescription>
					)}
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
	const [main, ...extras] = variants;
	const sizeFields = (variant: VariantDraft, index: number) => (
		<>
			{showVolume && <VolumeField value={variant.capacityMl} disabled={disabled} onChange={(ml) => update(index, { capacityMl: ml })} />}
			{showVolume && <NumberField label="Weight (g)" value={variant.weightG ?? null} disabled={disabled} onCommit={(n) => update(index, { weightG: n })} />}
			<NumberField label="Count" integer value={variant.count ?? null} disabled={disabled} onCommit={(n) => update(index, { count: n })} />
		</>
	);

	return (
		<div className="flex flex-col gap-4">
			{main && (
				<DefaultSizeRow required={showVolume} missing={showVolume && main.capacityMl == null && main.weightG == null && main.count == null}>
					{sizeFields(main, 0)}
				</DefaultSizeRow>
			)}
			<OtherSizes disabled={disabled} onAdd={() => setVariants([...variants, { label: "", capacityMl: null, imageKey: null }])}>
				{extras.map((variant, i) => {
					const index = i + 1;
					return (
						<ExtraSizeRow
							key={index}
							photo={<VariantImageButton value={variant.imageKey} disabled={disabled} onChange={(key) => update(index, { imageKey: key })} />}
							label={
								<Input
									disabled={disabled}
									placeholder="e.g. Travel size"
									value={variant.label}
									onChange={(event) => update(index, { label: event.target.value })}
								/>
							}
							remove={
								<Button
									type="button"
									size="icon"
									variant="ghost"
									disabled={disabled}
									onClick={() => setVariants(variants.filter((_, j) => j !== index))}
									aria-label="Remove size"
								>
									<X />
								</Button>
							}
						>
							{sizeFields(variant, index)}
							{showVolume && <RefillToggle checked={!!variant.isRefill} disabled={disabled} onChange={(isRefill) => update(index, { isRefill })} />}
						</ExtraSizeRow>
					);
				})}
			</OtherSizes>
		</div>
	);
}

/**
 * The product's own size: what the product photos show and what you usually buy.
 * It has no name or photo of its own; for consumables its size is required.
 */
function DefaultSizeRow({ required, missing, children }: { required: boolean; missing: boolean; children: ReactNode }) {
	return (
		<div className="flex flex-col gap-1.5" data-testid="default-size">
			<Label>
				Size
				{required && (
					<span className="text-destructive" aria-hidden>
						*
					</span>
				)}
			</Label>
			<div
				className={cn(
					"flex flex-wrap items-end gap-2 rounded-[12px] bg-brand-subtle/60 p-2 shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.06)]",
					missing && "shadow-[inset_0_0_0_1px_var(--color-destructive)]",
				)}
			>
				{children}
			</div>
			<p className={cn("text-meta", missing ? "text-destructive" : "text-muted-foreground")}>
				{missing ? "Add the size you have: volume, weight or count." : "The size you have. The product photos show this one."}
			</p>
		</div>
	);
}

/** Extra sizes you also buy (a refill pouch, a travel size), each named and with its own photo. */
function OtherSizes({ disabled, onAdd, loading, children }: { disabled: boolean; onAdd: () => void; loading?: boolean; children: ReactNode }) {
	const rows = Children.count(children);
	return (
		<div className="flex flex-col gap-1.5">
			{rows > 0 && <Label>Other sizes</Label>}
			{rows > 0 && <div className="flex flex-col gap-2">{children}</div>}
			<div>
				<Button type="button" size="sm" variant="outline" disabled={disabled} loading={loading} onClick={onAdd}>
					<Plus /> Add another size
				</Button>
			</div>
		</div>
	);
}

function ExtraSizeRow({ photo, label, remove, children }: { photo: ReactNode; label: ReactNode; remove: ReactNode; children: ReactNode }) {
	return (
		<div data-testid="extra-size" className="flex flex-wrap items-end gap-2 rounded-[12px] bg-black/[0.025] p-2 shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.06)]">
			{photo}
			<div className="flex min-w-32 flex-1 flex-col gap-1">
				<Label className="text-meta text-muted-foreground">Name</Label>
				{label}
			</div>
			{children}
			{remove}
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
	const [main, ...extras] = product.variants;

	return (
		<div className="flex flex-col gap-4 border-t pt-4">
			{main && <VariantManagerRow product={product} variant={main} showVolume={showVolume} disabled={disabled} isDefault />}
			<OtherSizes disabled={disabled} loading={addVariant.isPending} onAdd={() => addVariant.mutate({ productId: product.id, input: {} })}>
				{extras.map((variant) => (
					<VariantManagerRow key={variant.id} product={product} variant={variant} showVolume={showVolume} disabled={disabled} />
				))}
			</OtherSizes>
		</div>
	);
}

function VariantManagerRow({
	product,
	variant,
	showVolume,
	disabled,
	isDefault = false,
}: {
	product: BathroomProductWithVariants;
	variant: BathroomVariantWithStock;
	showVolume: boolean;
	disabled: boolean;
	isDefault?: boolean;
}) {
	const editVariant = useEditBathroomVariant();
	const [label, setLabel] = useState(variant.label ?? "");

	const save = (input: EditVariantInput) => editVariant.mutate({ id: variant.id, input });

	const sizeFields = (
		<>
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
		</>
	);

	if (isDefault)
		return (
			<DefaultSizeRow required={showVolume} missing={showVolume && variant.capacityMl == null && variant.weightG == null && variant.count == null}>
				{sizeFields}
			</DefaultSizeRow>
		);

	return (
		<ExtraSizeRow
			photo={<VariantImageButton value={variant.imageKey} disabled={disabled} onChange={(key) => save({ imageKey: key })} />}
			label={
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
			}
			remove={<DeleteBathroomVariantDialog variant={variant} label={[generateBathroomName(product), variant.label].filter(Boolean).join(" · ")} />}
		>
			{sizeFields}
			{showVolume && <RefillToggle checked={variant.isRefill} disabled={disabled} onChange={(isRefill) => save({ isRefill })} />}
		</ExtraSizeRow>
	);
}

/** Marks another size as a refill (a pouch): it tops up an open bottle instead of being opened. */
function RefillToggle({ checked, disabled, onChange }: { checked: boolean; disabled: boolean; onChange: (isRefill: boolean) => void }) {
	const id = useId();
	return (
		<div className="flex h-8 items-center gap-1.5" title="Tops up an open bottle instead of being opened">
			<Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(c) => onChange(c === true)} />
			<label htmlFor={id} className="text-meta text-muted-foreground">
				Refill
			</label>
		</div>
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
