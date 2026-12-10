"use client";

import { BottleHolds, BottleStyle, ContainerType } from "@/generated/prisma/enums";
import { Plus, Trash2 } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

import { GoesWithField } from "@/components/goes-with-field";
import { ItemOrders } from "@/components/orders-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, useAppForm, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PhotosField } from "@/components/photos-field";
import { ArchivedCheckbox } from "@/components/places/place-fields";
import { generatePackingGearName } from "@/lib/packing-gear-tile";
import { BrandLineFields, ColorField } from "../_components/brand-fields";
import { useCreateContainer, useDeleteContainer, useEditContainer } from "./_data/mutations";
import { createContainerSchema, editContainerSchema } from "./_data/schemas";
import type { ItemImageInput, ContainerWithImages } from "@/lib/item-images";
import type { ContainerWithOrders } from "./_data/api";

export function CreateContainerDialog() {
	const [open, setOpen] = useState(false);
	const createContainer = useCreateContainer();
	const isPending = createContainer.isPending;

	const form = useAppForm({
		schema: createContainerSchema,
		defaultValues: {
			name: "",
			brand: null as string | null,
			line: null as string | null,
			color: null as string | null,
			type: null as ContainerType | null,
			capacityMl: null as number | null,
			style: null as BottleStyle | null,
			holds: null as BottleHolds | null,
			quantity: 1 as number | undefined,
			images: [] as ItemImageInput[],
		},
	});

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await createContainer.mutateAsync(data);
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
			<DialogTrigger render={<Button aria-label="Add container" className="max-sm:w-8 max-sm:px-0" />}>
				<Plus />
				<span className="max-sm:sr-only">Add container</span>
			</DialogTrigger>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
				<Form {...form}>
					<form onSubmit={onSubmit} className="flex flex-col gap-5">
						<DialogHeader>
							<DialogTitle>Add container</DialogTitle>
						</DialogHeader>
						<ContainerBody form={form} disabled={isPending} />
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
 * Edit a container. Controlled: the library opens it when a card is clicked, so one
 * dialog serves the whole grid. Delete sits bottom-left.
 */
export function EditContainerDialog({
	container,
	open,
	onOpenChange,
}: {
	container: ContainerWithOrders | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const editContainer = useEditContainer();
	const isPending = editContainer.isPending;
	const defaults = () => ({
		name: container?.name ?? "",
		brand: container?.brandName ?? null,
		line: container?.line ?? null,
		color: container?.color ?? null,
		type: (container?.type ?? null) as ContainerType | null,
		capacityMl: container?.capacityMl ?? null,
		style: container?.style ?? null,
		holds: container?.holds ?? null,
		quantity: (container?.quantity ?? 1) as number | undefined,
		images: (container?.images.map(({ key, label }) => ({ key, label })) ?? []) as ItemImageInput[],
		archived: !!container?.archivedAt,
	});

	const form = useAppForm({
		schema: editContainerSchema,
		defaultValues: defaults(),
	});

	const onSubmit = form.handleSubmit(async (data) => {
		if (!container) return;
		try {
			await editContainer.mutateAsync({ id: container.id, input: data });
			onOpenChange(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	});

	useEffect(() => {
		form.reset(defaults());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [container]);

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
							<span className="text-eyebrow text-brand-ink">Edit container</span>
							<DialogTitle>{container && generatePackingGearName(container)}</DialogTitle>
						</DialogHeader>
						<ContainerBody form={form} disabled={isPending} editing />
						{container && <GoesWithField recordId={container.id} />}
						{container && <ItemOrders orders={container.orders} app="containers" itemId={container.id} />}
						<DialogFooter className="sm:justify-between">
							{container && <DeleteContainerDialog container={container} onDeleted={() => onOpenChange(false)} />}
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
 * name/type/quantity/place fields on the other. Stacks to a single column on narrow
 * screens.
 */
function ContainerBody({ form, disabled, editing }: { form: AppForm<any>; disabled: boolean; editing?: boolean }) {
	return (
		<div className="flex flex-col gap-5 sm:flex-row sm:gap-5">
			<PhotosField form={form} disabled={disabled} />
			<ContainerFields form={form} disabled={disabled} editing={editing} />
		</div>
	);
}

/** The shared brand/line/name/color/type/quantity/place fields. */
function ContainerFields({ form, disabled, editing }: { form: AppForm<any>; disabled: boolean; editing?: boolean }) {
	return (
		<div className="flex min-w-0 flex-1 flex-col gap-4">
			<BrandLineFields form={form} disabled={disabled} placeholders={{ brand: "e.g. Eagle Creek", line: "e.g. Pack-It" }} />
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<FormField
					control={form.control}
					name="name"
					render={({ field }) => (
						<FormItem className="flex flex-col">
							<FormLabel>Name</FormLabel>
							<FormControl>
								<Input disabled={disabled} placeholder="e.g. Packing cube" {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<ColorField form={form} disabled={disabled} />
			</div>
			<FormField
				control={form.control}
				name="type"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Type</FormLabel>
						<Select value={field.value ?? null} onValueChange={field.onChange} disabled={disabled}>
							<FormControl>
								<SelectTrigger className="w-full">
									<SelectValue placeholder="What goes in it" />
								</SelectTrigger>
							</FormControl>
							<SelectContent>
								{Object.keys(ContainerType).map((type) => (
									<SelectItem value={type} key={type}>
										{type}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<FormMessage />
					</FormItem>
				)}
			/>
			{form.watch("type") === ContainerType.Bottle && <BottleFields form={form} disabled={disabled} />}
			<FormField
				control={form.control}
				name="quantity"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Quantity</FormLabel>
						<FormControl>
							<Input
								type="number"
								min={1}
								disabled={disabled}
								data-testid="quantity-input"
								{...field}
								value={field.value ?? ""}
								onChange={(event) => field.onChange(event.target.value === "" ? undefined : Math.max(1, Math.trunc(+event.target.value)))}
							/>
						</FormControl>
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

const STYLE_LABELS: Record<BottleStyle, string> = {
	[BottleStyle.Squeeze]: "Squeeze",
	[BottleStyle.Spray]: "Spray",
	[BottleStyle.CreamJar]: "Cream jar",
	[BottleStyle.Pump]: "Pump",
};

const HOLDS_LABELS: Record<BottleHolds, string> = {
	[BottleHolds.Liquid]: "Liquids only",
	[BottleHolds.Gel]: "Gels and liquids",
	[BottleHolds.Cream]: "Creams, gels and liquids",
};

/** A travel bottle's size and kind, which decide what can be decanted into it on a trip. */
function BottleFields({ form, disabled }: { form: AppForm<any>; disabled: boolean }) {
	return (
		<div className="grid grid-cols-1 gap-4 sm:grid-cols-2" data-testid="bottle-fields">
			<FormField
				control={form.control}
				name="capacityMl"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Capacity (mL)</FormLabel>
						<FormControl>
							<Input
								type="number"
								inputMode="decimal"
								min={1}
								step="any"
								placeholder="e.g. 89"
								disabled={disabled}
								{...field}
								value={field.value ?? ""}
								onChange={(event) => field.onChange(event.target.value === "" ? null : Math.max(0, +event.target.value))}
							/>
						</FormControl>
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={form.control}
				name="style"
				render={({ field }) => (
					<FormItem className="flex flex-col">
						<FormLabel>Style</FormLabel>
						<Select value={field.value ?? null} onValueChange={field.onChange} disabled={disabled}>
							<FormControl>
								<SelectTrigger className="w-full" aria-label="Style">
									<SelectValue placeholder="How it dispenses">{(value: BottleStyle | null) => (value ? STYLE_LABELS[value] : "How it dispenses")}</SelectValue>
								</SelectTrigger>
							</FormControl>
							<SelectContent>
								{Object.values(BottleStyle).map((style) => (
									<SelectItem value={style} key={style}>
										{STYLE_LABELS[style]}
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
				name="holds"
				render={({ field }) => (
					<FormItem className="flex flex-col sm:col-span-2">
						<FormLabel>Holds</FormLabel>
						<Select value={field.value ?? null} onValueChange={field.onChange} disabled={disabled}>
							<FormControl>
								<SelectTrigger className="w-full" aria-label="Holds">
									<SelectValue placeholder="The thickest it takes">
										{(value: BottleHolds | null) => (value ? HOLDS_LABELS[value] : "The thickest it takes")}
									</SelectValue>
								</SelectTrigger>
							</FormControl>
							<SelectContent>
								{Object.values(BottleHolds).map((holds) => (
									<SelectItem value={holds} key={holds}>
										{HOLDS_LABELS[holds]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<FormMessage />
					</FormItem>
				)}
			/>
		</div>
	);
}

export function DeleteContainerDialog({ container, onDeleted }: { container: ContainerWithImages; onDeleted?: () => void }) {
	const [open, setOpen] = useState(false);
	const deleteContainer = useDeleteContainer();
	const isPending = deleteContainer.isPending;
	const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		e.stopPropagation();
		try {
			await deleteContainer.mutateAsync(container.id);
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
					<DialogTitle>Delete {generatePackingGearName(container)}?</DialogTitle>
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
