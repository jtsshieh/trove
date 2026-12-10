"use client";

import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link2, Plus, Trash2, X } from "lucide-react";
import React, { FormEvent, useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { DeviceType, ElectronicKind, PrinterTech } from "@/generated/prisma/enums";

import { ProductOrders } from "@/app/(app)/orders/_components/product-orders";
import { SupplySizes } from "@/app/(app)/inventory/_components/supply-sizes";
import { GoesWithField } from "@/components/goes-with-field";
import { ItemNatureField } from "@/components/item-nature-field";
import { ItemOrders, type OrderDraft } from "@/components/orders-field";
import { PhotosField, type PhotoScan } from "@/components/photos-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormMessage, useAppForm, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { generateElectronicName } from "@/lib/generate-electronic-name";
import type { ItemImageInput } from "@/lib/item-images";
import { cn } from "@/lib/utils";

import type { ElectronicWithLinks } from "./_data/api";
import { scanElectronicImage } from "./_data/api";
import { useCreateElectronic, useCreateElectronicLink, useDeleteElectronic, useDeleteElectronicLink, useEditElectronic } from "./_data/mutations";
import { brandsQueryOptions, electronicsQueryOptions } from "./_data/queries";
import { createElectronicSchema, editElectronicSchema, type ElectronicPortInput } from "./_data/schemas";
import { CONNECTORS, DEVICE_TYPE_META, KIND_DEVICE_TYPES, KIND_META, PRINT_TECH_LABEL } from "./kinds";
import { ArchivedFormField } from "@/components/places/place-fields";

/** "Scan a photo" in the create dialog: the LLM reads what it is, its kind, brand, line, model and wattage. */
const ELECTRONIC_SCAN: PhotoScan = { run: scanElectronicImage, fields: ["name", "kind", "brand", "line", "model", "wattage"] };

/** The form's values for a new item, or for editing `electronic`. */
function electronicDefaults(electronic: ElectronicWithLinks | null) {
	return {
		name: electronic?.name ?? "",
		kind: (electronic?.kind ?? null) as ElectronicKind | null,
		brand: electronic?.brandName ?? undefined,
		line: electronic?.line ?? null,
		model: electronic?.model ?? undefined,
		color: electronic?.color ?? null,
		// One slot per unit, filled at the unit's position.
		serials: (electronic?.serials ?? []).reduce<string[]>((all, { position, serial }) => {
			all[position] = serial;
			return Array.from(all, (v) => v ?? "");
		}, []),
		acquiredAt: (electronic?.acquiredAt ?? null) as Date | null,
		archived: (electronic ? !!electronic.archivedAt : undefined) as boolean | undefined,
		quantity: (electronic?.quantity ?? 1) as number | undefined,
		notes: electronic?.notes ?? undefined,
		images: (electronic?.images ?? []).map(({ key, label }) => ({ key, label })) as ItemImageInput[],
		wattage: electronic?.wattage ?? null,
		capacityMah: electronic?.capacityMah ?? null,
		capacityWh: electronic?.capacityWh ?? null,
		connectorA: electronic?.connectorA ?? null,
		connectorB: electronic?.connectorB ?? null,
		lengthM: electronic?.lengthM ?? null,
		storageGb: electronic?.storageGb ?? null,
		deviceType: (electronic?.deviceType ?? null) as DeviceType | null,
		chip: electronic?.chip ?? null,
		ramGb: electronic?.ramGb ?? null,
		screenIn: electronic?.screenIn ?? null,
		year: electronic?.year ?? null,
		caseMm: electronic?.caseMm ?? null,
		cellular: electronic?.cellular ?? null,
		printTech: (electronic?.printTech ?? null) as PrinterTech | null,
		ink: electronic?.ink ?? null,
		features: electronic?.features ?? null,
		ports: (electronic?.ports ?? []).map(({ connector, count }) => ({ connector, count })) as ElectronicPortInput[],
		orders: (electronic?.orders ?? []).map(({ retailer, orderNumber, orderedAt, quantity, unitPriceCents, listPriceCents, currency }) => ({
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

/** Per-user brands tagged for the Electronics app (the shared Brand table spans apps). */
function useElectronicsBrandNames(): string[] {
	const { data: brands } = useQuery(brandsQueryOptions);
	return (brands ?? []).filter((b) => b.inElectronics).map((b) => b.name);
}

/** Add an item; `defaultKind` preselects one (Case on the Cases & protection tab). */
export function CreateElectronicDialog({ defaultKind }: { defaultKind?: ElectronicKind } = {}) {
	const [open, setOpen] = useState(false);
	const createElectronic = useCreateElectronic();
	const isPending = createElectronic.isPending;
	const brandNames = useElectronicsBrandNames();
	const form = useAppForm({
		schema: createElectronicSchema,
		defaultValues: { ...electronicDefaults(null), kind: defaultKind ?? null },
	});

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await createElectronic.mutateAsync(data);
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
						<ElectronicBody form={form} brandNames={brandNames} disabled={isPending} scan />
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
 * dialog serves the whole list. Delete lives here (bottom-left) rather than on
 * every tile, as in the wardrobe.
 */
export function EditElectronicDialog({
	electronic,
	open,
	onOpenChange,
	onOpenPart,
}: {
	electronic: ElectronicWithLinks | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Opens one of its parts (a NAS drive, a filter) in this dialog. */
	onOpenPart?: (id: string) => void;
}) {
	const parts = electronic?.asDevice.filter(({ accessory }) => accessory.kind === ElectronicKind.Part).map(({ accessory }) => accessory) ?? [];
	const editElectronic = useEditElectronic();
	const isPending = editElectronic.isPending;
	const brandNames = useElectronicsBrandNames();
	const defaults = () => electronicDefaults(electronic);
	const form = useAppForm({
		schema: editElectronicSchema,
		defaultValues: defaults(),
	});

	const onSubmit = form.handleSubmit(async (data) => {
		if (!electronic) return;
		try {
			// Orders are managed in the Orders app; saving the item leaves them be.
			await editElectronic.mutateAsync({ id: electronic.id, input: { ...data, orders: undefined } });
			onOpenChange(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	});

	useEffect(() => {
		form.reset(defaults());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [electronic]);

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
							<DialogTitle>{electronic ? generateElectronicName(electronic) : "Edit item"}</DialogTitle>
						</DialogHeader>
						<ElectronicBody form={form} brandNames={brandNames} disabled={isPending} supply={electronic?.item?.nature === "Consumable"} />
						{electronic?.item && <ItemNatureField itemId={electronic.item.id} nature={electronic.item.nature} options={["Consumable"]} />}
						{electronic?.item && <SupplySizes itemId={electronic.item.id} disabled={isPending} />}
						{parts.length > 0 && (
							<section aria-labelledby="electronic-parts" className="flex flex-col gap-2">
								<h3 id="electronic-parts" className="text-label">
									Parts
								</h3>
								<div className="flex flex-wrap gap-2" data-testid="electronic-parts">
									{parts.map((part) => (
										<Button key={part.id} type="button" variant="outline" size="sm" onClick={() => onOpenPart?.(part.id)}>
											{part.quantity > 1 ? `${part.quantity}× ` : ""}
											{part.line || part.name}
										</Button>
									))}
								</div>
							</section>
						)}
						{electronic && <AssociatedItems electronic={electronic} disabled={isPending} />}
						{electronic && <GoesWithField recordId={electronic.id} />}
						{electronic?.item?.nature === "Consumable" ? (
							<ProductOrders app="electronics" itemId={electronic.id} />
						) : (
							electronic && <ItemOrders orders={electronic.orders ?? []} app="electronics" itemId={electronic.id} />
						)}
						<DialogFooter className="sm:justify-between">
							{electronic && <DeleteElectronicDialog electronic={electronic} onDeleted={() => onOpenChange(false)} />}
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
 * The dialog body: a large photo on one side and the item's fields on the
 * other.
 * Stacks to a single column on narrow screens.
 */
function ElectronicBody({
	form,
	brandNames,
	disabled,
	scan,
	supply,
}: {
	form: AppForm<any>;
	brandNames: string[];
	disabled: boolean;
	scan?: boolean;
	supply?: boolean;
}) {
	return (
		<div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
			<PhotosField form={form} disabled={disabled} scan={scan ? ELECTRONIC_SCAN : undefined} />
			<ElectronicFields form={form} brandNames={brandNames} disabled={disabled} supply={supply} />
		</div>
	);
}

/**
 * The item's fields: what it is, its brand and line, the specs its kind is told
 * apart by, when it came, and the orders it came from.
 */
function ElectronicFields({
	form,
	brandNames,
	disabled,
	supply,
}: {
	form: AppForm<any>;
	brandNames: string[];
	disabled: boolean;
	/** Used up and restocked: Stock counts what's left, so it has no Qty or serials of its own. */
	supply?: boolean;
}) {
	const brandListId = useId();
	const connectorListId = useId();
	const kind = form.watch("kind") as ElectronicKind | null;
	const quantity = (form.watch("quantity") as number | undefined) ?? 1;
	const deviceType = form.watch("deviceType") as DeviceType | null;
	const deviceTypes = kind ? KIND_DEVICE_TYPES[kind] : undefined;
	// The specs a device's type is told apart by; an untyped device gets the common ones.
	const isDevice = kind === ElectronicKind.Device;
	const has = (...types: (DeviceType | null)[]) => isDevice && types.includes(deviceType);
	const computer = [DeviceType.Phone, DeviceType.Tablet, DeviceType.Laptop, DeviceType.Desktop];
	return (
		<div className="grid min-w-0 flex-1 grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
			<datalist id={connectorListId}>
				{CONNECTORS.map((connector) => (
					<option key={connector} value={connector}>
						{connector}
					</option>
				))}
			</datalist>
			<FormField
				control={form.control}
				name="kind"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Kind</FormLabel>
						{/* A select, not a segmented control: five kinds don't fit across a narrow dialog. */}
						<Select
							value={field.value ?? null}
							onValueChange={(value) => {
								if (!value) return;
								field.onChange(value);
								// A phone isn't a smart home type: drop a type the new kind doesn't offer.
								const type = form.getValues().deviceType as DeviceType | null;
								if (type && !KIND_DEVICE_TYPES[value as ElectronicKind]?.includes(type)) form.setValue("deviceType", null);
							}}
							disabled={disabled}
							items={Object.values(ElectronicKind).map((k) => ({ value: k, label: KIND_META[k].label }))}
						>
							<SelectTrigger className="w-full" aria-label="Kind">
								<SelectValue placeholder="Pick a kind" />
							</SelectTrigger>
							<SelectContent>
								{Object.values(ElectronicKind).map((k) => {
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
						 * Free-form text + a datalist of the user's Electronics-domain
						 * brands: pick an existing one or type a brand-new name (the server
						 * connect-or-creates it and tags it for this app on save).
						 */}
						<Input disabled={disabled} placeholder="e.g. Anker" list={brandListId} {...field} value={field.value ?? ""} />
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
							placeholder="e.g. PowerIQ 3.0"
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
							<Input disabled={disabled} placeholder="e.g. Dual USB-C Charger" {...field} value={field.value ?? ""} />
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
						<Input disabled={disabled} placeholder="e.g. A2732" spellCheck={false} {...field} value={field.value ?? ""} />
						<FormMessage />
					</FormItem>
				)}
			/>
			{!supply && (
				<FormField
					control={form.control}
					name="serials"
					render={({ field }) => (
						<SerialsField quantity={quantity} value={(field.value as string[] | undefined) ?? []} onChange={field.onChange} disabled={disabled} />
					)}
				/>
			)}
			{(kind === ElectronicKind.Charger || kind === ElectronicKind.PowerBank || kind === ElectronicKind.Cable) && (
				<NumberFormField form={form} name="wattage" label={kind === ElectronicKind.Cable ? "Rated power" : "Total output"} unit="W" disabled={disabled} />
			)}
			{kind === ElectronicKind.PowerBank && (
				<>
					<NumberFormField form={form} name="capacityMah" label="Capacity" unit="mAh" integer disabled={disabled} />
					<NumberFormField form={form} name="capacityWh" label="Energy" unit="Wh" disabled={disabled} />
				</>
			)}
			{kind === ElectronicKind.Cable && (
				<>
					<NumberFormField form={form} name="lengthM" label="Length" unit="m" disabled={disabled} />
					<ConnectorFormField form={form} name="connectorA" label="From" listId={connectorListId} disabled={disabled} />
					<ConnectorFormField form={form} name="connectorB" label="To" listId={connectorListId} disabled={disabled} />
				</>
			)}
			{deviceTypes && (
				<FormField
					control={form.control}
					name="deviceType"
					render={({ field }) => (
						<FormItem className="flex flex-col">
							<FormLabel>Type</FormLabel>
							<Select
								value={field.value ?? null}
								onValueChange={(value) => field.onChange(value ?? null)}
								disabled={disabled}
								items={deviceTypes.map((t) => ({ value: t, label: DEVICE_TYPE_META[t].label }))}
							>
								<SelectTrigger className="w-full" aria-label="Type">
									<SelectValue placeholder="Pick a type" />
								</SelectTrigger>
								<SelectContent>
									{deviceTypes.map((t) => {
										const Icon = DEVICE_TYPE_META[t].icon;
										return (
											<SelectItem key={t} value={t}>
												<Icon className="text-muted-foreground" />
												{DEVICE_TYPE_META[t].label}
											</SelectItem>
										);
									})}
								</SelectContent>
							</Select>
							<FormMessage />
						</FormItem>
					)}
				/>
			)}
			{deviceTypes && <NumberFormField form={form} name="year" label="Year" integer disabled={disabled} />}
			{has(DeviceType.Printer) && (
				<>
					<FormField
						control={form.control}
						name="printTech"
						render={({ field }) => (
							<FormItem className="flex flex-col">
								<FormLabel>Printer kind</FormLabel>
								<Select
									value={field.value ?? null}
									onValueChange={(value) => field.onChange(value ?? null)}
									disabled={disabled}
									items={Object.values(PrinterTech).map((t) => ({ value: t, label: PRINT_TECH_LABEL[t] }))}
								>
									<SelectTrigger className="w-full" aria-label="Printer kind">
										<SelectValue placeholder="Inkjet or laser" />
									</SelectTrigger>
									<SelectContent>
										{Object.values(PrinterTech).map((t) => (
											<SelectItem key={t} value={t}>
												{PRINT_TECH_LABEL[t]}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								<FormMessage />
							</FormItem>
						)}
					/>
					<TextFormField form={form} name="ink" label={"Ink / toner"} placeholder="e.g. HP 923 / 923e" disabled={disabled} />
				</>
			)}
			{has(...computer, DeviceType.Watch, DeviceType.Headphones, DeviceType.Streaming, DeviceType.Other, null) && (
				<TextFormField form={form} name="chip" label="Chip" placeholder="e.g. M2 Pro" disabled={disabled} />
			)}
			{has(...computer) && <NumberFormField form={form} name="ramGb" label="Memory" unit="GB" integer disabled={disabled} />}
			{has(...computer, DeviceType.Watch, DeviceType.Streaming, DeviceType.Other, null) && (
				<NumberFormField form={form} name="storageGb" label="Storage" unit="GB" integer disabled={disabled} />
			)}
			{has(...computer) && <NumberFormField form={form} name="screenIn" label="Screen" unit="in" disabled={disabled} />}
			{has(DeviceType.Watch) && <NumberFormField form={form} name="caseMm" label="Case size" unit="mm" integer disabled={disabled} />}
			{has(DeviceType.Watch, DeviceType.Tablet) && (
				<FormField
					control={form.control}
					name="cellular"
					render={({ field }) => {
						const [off, on] = deviceType === DeviceType.Watch ? ["GPS", "GPS + Cellular"] : ["Wi-Fi", "Wi-Fi + Cellular"];
						const items = [
							{ value: "no", label: off },
							{ value: "yes", label: on },
						];
						return (
							<FormItem className="flex flex-col">
								<FormLabel>Connectivity</FormLabel>
								<Select
									value={field.value == null ? null : field.value ? "yes" : "no"}
									onValueChange={(value) => field.onChange(value == null ? null : value === "yes")}
									disabled={disabled}
									items={items}
								>
									<SelectTrigger className="w-full" aria-label="Connectivity">
										<SelectValue placeholder={`${off} or cellular`} />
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
						);
					}}
				/>
			)}
			{deviceTypes && (
				<TextFormField
					form={form}
					name="features"
					label="Other specs"
					placeholder={deviceType === DeviceType.Printer ? "e.g. Print, copy, scan, fax · auto duplex" : "e.g. 10-core CPU, 16-core GPU"}
					className="sm:col-span-2"
					disabled={disabled}
				/>
			)}
			{(kind === ElectronicKind.Charger || kind === ElectronicKind.PowerBank) && (
				<FormField
					control={form.control}
					name="ports"
					render={({ field }) => (
						<FormItem className="flex flex-col sm:col-span-2">
							<FormLabel>Ports</FormLabel>
							<PortsField value={(field.value ?? []) as ElectronicPortInput[]} onChange={field.onChange} listId={connectorListId} disabled={disabled} />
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

/** A spec typed as a number with its unit beside it ("20" W); cleared when empty. */
function NumberFormField({
	form,
	name,
	label,
	unit,
	integer,
	disabled,
}: {
	form: AppForm<any>;
	name: string;
	label: string;
	unit?: string;
	integer?: boolean;
	disabled: boolean;
}) {
	return (
		<FormField
			control={form.control}
			name={name}
			render={({ field }) => (
				<FormItem className="flex flex-col">
					<FormLabel>{label}</FormLabel>
					<NumberInput
						label={label}
						unit={unit}
						integer={integer}
						disabled={disabled}
						value={(field.value ?? null) as number | null}
						onChange={field.onChange}
					/>
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}

/** A number typed freely ("20", "1.5"), kept as a draft while it's mid-edit. */
function NumberInput({
	value,
	onChange,
	label,
	unit,
	integer,
	disabled,
}: {
	value: number | null;
	onChange: (value: number | null) => void;
	label: string;
	unit?: string;
	integer?: boolean;
	disabled: boolean;
}) {
	const shown = value == null ? "" : String(value);
	const [draft, setDraft] = useState(shown);
	const [synced, setSynced] = useState(value);
	if (synced !== value) {
		setSynced(value);
		setDraft(shown);
	}
	return (
		<InputGroup>
			<InputGroupInput
				aria-label={label}
				inputMode={integer ? "numeric" : "decimal"}
				disabled={disabled}
				value={draft}
				onChange={(e) => {
					setDraft(e.target.value);
					const v = e.target.value.replace(/[,\s]/g, "");
					if (!v) {
						setSynced(null);
						onChange(null);
					} else if ((integer ? /^\d+$/ : /^\d+(\.\d*)?$/).test(v) && Number(v) > 0) {
						setSynced(Number(v));
						onChange(Number(v));
					}
				}}
				onBlur={() => setDraft(value == null ? "" : String(value))}
			/>
			{unit && (
				<InputGroupAddon align="inline-end">
					<InputGroupText>{unit}</InputGroupText>
				</InputGroupAddon>
			)}
		</InputGroup>
	);
}

/** A short text spec ("M2 Pro"), saved as null when cleared. */
function TextFormField({
	form,
	name,
	label,
	placeholder,
	className,
	disabled,
}: {
	form: AppForm<any>;
	name: string;
	label: string;
	placeholder: string;
	className?: string;
	disabled: boolean;
}) {
	return (
		<FormField
			control={form.control}
			name={name}
			render={({ field }) => (
				<FormItem className={cn("flex flex-col", className)}>
					<FormLabel>{label}</FormLabel>
					<Input disabled={disabled} placeholder={placeholder} {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value || null)} />
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}

/** A cable end: one of the common connectors, or any other typed in. */
function ConnectorFormField({ form, name, label, listId, disabled }: { form: AppForm<any>; name: string; label: string; listId: string; disabled: boolean }) {
	return (
		<FormField
			control={form.control}
			name={name}
			render={({ field }) => (
				<FormItem className="flex flex-col">
					<FormLabel>{label}</FormLabel>
					<Input
						disabled={disabled}
						placeholder="e.g. USB-C"
						list={listId}
						{...field}
						value={field.value ?? ""}
						onChange={(e) => field.onChange(e.target.value || null)}
					/>
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}

/** A charger's or power bank's ports, one row per connector type: "2 × USB-C". */
function PortsField({
	value,
	onChange,
	listId,
	disabled,
}: {
	value: readonly ElectronicPortInput[];
	onChange: (ports: ElectronicPortInput[]) => void;
	listId: string;
	disabled: boolean;
}) {
	const set = (i: number, patch: Partial<ElectronicPortInput>) => onChange(value.map((p, j) => (j === i ? { ...p, ...patch } : p)));
	return (
		<div className="flex flex-col gap-2">
			{value.map((port, i) => (
				<div key={i} className="flex items-center gap-2">
					<InputGroup className="w-20 shrink-0">
						<InputGroupInput
							aria-label="How many"
							type="number"
							inputMode="numeric"
							min={1}
							disabled={disabled}
							value={port.count}
							onChange={(e) => set(i, { count: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
						/>
						<InputGroupAddon align="inline-end">
							<InputGroupText>×</InputGroupText>
						</InputGroupAddon>
					</InputGroup>
					<Input
						aria-label="Connector"
						placeholder="e.g. USB-C"
						list={listId}
						disabled={disabled}
						value={port.connector}
						onChange={(e) => set(i, { connector: e.target.value })}
					/>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						disabled={disabled}
						aria-label="Remove this port"
						onClick={() => onChange(value.filter((_, j) => j !== i))}
					>
						<X />
					</Button>
				</div>
			))}
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="self-start"
				disabled={disabled}
				onClick={() => onChange([...value, { connector: value.length ? "" : "USB-C", count: 1 }])}
			>
				<Plus />
				Add port
			</Button>
		</div>
	);
}

/**
 * "Associated items" — add/remove accessory links via a picker of the user's other
 * electronics. Links are persisted immediately (independent of the form submit), so
 * this only appears on an existing item (it needs the saved electronic's id).
 */
function AssociatedItems({ electronic, disabled }: { electronic: ElectronicWithLinks; disabled: boolean }) {
	const { data: all } = useSuspenseQuery(electronicsQueryOptions);
	const createLink = useCreateElectronicLink();
	const deleteLink = useDeleteElectronicLink();
	const busy = createLink.isPending || deleteLink.isPending;
	const [pick, setPick] = useState<string>("");

	// Always read links/candidates from the live query (which the mutations
	// invalidate) so chips + the picker refresh immediately after a link change,
	// rather than from the dialog's stale `electronic` prop snapshot.
	const live = all.find((e) => e.id === electronic.id) ?? electronic;

	// The current item's links, in both directions, as {linkId, name}.
	const current = [
		...live.asDevice.map((l) => ({
			linkId: l.id,
			name: generateElectronicName(l.accessory),
		})),
		...live.asAccessory.map((l) => ({
			linkId: l.id,
			name: generateElectronicName(l.device),
		})),
	];
	const linkedIds = new Set([...live.asDevice.map((l) => l.accessoryId), ...live.asAccessory.map((l) => l.deviceId)]);
	const candidates = all.filter((e) => e.id !== electronic.id && !linkedIds.has(e.id));

	async function add() {
		if (!pick) return;
		try {
			// This item is the device; the picked item is the accessory.
			await createLink.mutateAsync({
				deviceId: electronic.id,
				accessoryId: pick,
			});
			setPick("");
			toast.success("Linked");
		} catch {
			// onError toast (with the server's message) already shown by the hook.
		}
	}

	async function remove(linkId: string) {
		try {
			await deleteLink.mutateAsync(linkId);
			toast.success("Unlinked");
		} catch {
			// onError toast already shown by the hook.
		}
	}

	return (
		<div className="flex flex-col gap-2 border-t border-black/[0.06] pt-4">
			<FormLabel>Associated items</FormLabel>
			<p className="text-meta text-muted-foreground">Things that go with it, like a pencil for an iPad. Saved as you change them.</p>
			{current.length > 0 && (
				<div className="flex flex-wrap gap-1.5">
					{current.map((c) => (
						<span
							key={c.linkId}
							className="bg-brand/10 text-brand-ink text-meta animate-rise inline-flex h-6.5 items-center gap-1 rounded-full pr-1 pl-2 font-medium"
						>
							<Link2 className="size-3" />
							{c.name}
							<button
								type="button"
								onClick={() => remove(c.linkId)}
								disabled={busy || disabled}
								aria-label={`Unlink ${c.name}`}
								className="hover:bg-brand/10 rounded-full p-0.5"
							>
								<X className="size-3" />
							</button>
						</span>
					))}
				</div>
			)}
			<div className="flex gap-2">
				<Select
					value={pick || null}
					onValueChange={(value) => setPick(value ?? "")}
					disabled={disabled}
					// SelectItem values are ids (CUIDs); pass items so the trigger renders
					// the item's name instead of the raw id.
					items={candidates.map((c) => ({ value: c.id, label: generateElectronicName(c) }))}
				>
					<SelectTrigger className="w-full">
						<SelectValue placeholder="Pick an item to link" />
					</SelectTrigger>
					<SelectContent>
						{candidates.map((c) => (
							<SelectItem key={c.id} value={c.id}>
								{generateElectronicName(c)}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Button type="button" variant="outline" onClick={add} loading={busy} disabled={!pick || disabled}>
					<Plus /> Link
				</Button>
			</div>
		</div>
	);
}

export function DeleteElectronicDialog({ electronic, onDeleted }: { electronic: ElectronicWithLinks; onDeleted?: () => void }) {
	const [open, setOpen] = useState(false);
	const deleteElectronic = useDeleteElectronic();
	const isPending = deleteElectronic.isPending;
	const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		// The confirm form portals out of the edit form, but React still bubbles its submit there.
		e.stopPropagation();
		try {
			await deleteElectronic.mutateAsync(electronic.id);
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
					<DialogTitle>Delete {generateElectronicName(electronic)}?</DialogTitle>
					<DialogDescription>It comes out of your electronics and off any trips that pack it.</DialogDescription>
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

/**
 * Serial numbers, one per unit: a single field for one, "Unit 1", "Unit 2"… when
 * there are several. Serials past the quantity stay until cleared, so lowering it
 * never silently drops one.
 */
function SerialsField({
	quantity,
	value,
	onChange,
	disabled,
}: {
	quantity: number;
	value: string[];
	onChange: (serials: string[]) => void;
	disabled: boolean;
}) {
	const slots = Math.max(1, quantity, value.length);
	const set = (i: number, serial: string) => onChange(Array.from({ length: Math.max(value.length, i + 1) }, (_, j) => (j === i ? serial : (value[j] ?? ""))));
	return (
		<FormItem className={cn("flex flex-col", slots > 1 && "col-span-2")}>
			<FormLabel>{slots > 1 ? "Serial numbers" : "Serial number"}</FormLabel>
			<div className={cn("grid gap-2", slots > 1 && "sm:grid-cols-2")}>
				{Array.from({ length: slots }, (_, i) =>
					slots > 1 ? (
						<InputGroup key={i}>
							<InputGroupAddon>
								<InputGroupText>Unit {i + 1}</InputGroupText>
							</InputGroupAddon>
							<InputGroupInput
								aria-label={`Serial number, unit ${i + 1}`}
								disabled={disabled}
								placeholder="Optional"
								spellCheck={false}
								className="font-mono"
								value={value[i] ?? ""}
								onChange={(e) => set(i, e.target.value)}
							/>
						</InputGroup>
					) : (
						<Input
							key={i}
							aria-label="Serial number"
							disabled={disabled}
							placeholder="Optional"
							spellCheck={false}
							value={value[0] ?? ""}
							onChange={(e) => set(0, e.target.value)}
						/>
					),
				)}
			</div>
			<FormMessage />
		</FormItem>
	);
}
