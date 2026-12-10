"use client";

import { fillFromCapture, useCapture } from "@/lib/capture";
import type { Document } from "@/generated/prisma/client";
import { Pencil, Plus, ScanLine, Trash } from "lucide-react";
import React, { FormEvent, useEffect, useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import { GoesWithField } from "@/components/goes-with-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, useAppForm, type AppForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ArchivedCheckbox } from "@/components/places/place-fields";
import { uploadImageFile } from "@/lib/image-pipeline";

import { scanDocumentImage } from "./_data/api";
import { useCreateDocument, useDeleteDocument, useEditDocument } from "./_data/mutations";
import { createDocumentSchema, editDocumentSchema } from "./_data/schemas";

/**
 * "Scan a photo" button for the name-only document form. Photographing a document
 * uploads it (only so the model can read it — the key is NOT stored on the Document),
 * scans it for a generic name, and fills the name input. Best-effort: a failed read
 * just leaves the field for manual entry.
 */
function ScanDocumentButton({ form, disabled }: { form: AppForm<any>; disabled?: boolean }) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [scanning, setScanning] = useState(false);

	async function onSelect(event: ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) return;
		setScanning(true);
		try {
			// The photo is uploaded only to be read by the model; it is never persisted
			// on the document, so we discard the returned key after scanning.
			const imageKey = await uploadImageFile(file);
			const res = await scanDocumentImage(imageKey);
			const name = res.suggestion?.name;
			if (typeof name === "string" && name.trim() !== "") {
				form.setValue("name" as never, name as never);
				toast.success("Scanned. Check the name.");
			} else {
				toast.error("Couldn't read that photo. Type the name manually.");
			}
		} catch {
			toast.error("Scan failed");
		} finally {
			setScanning(false);
		}
	}

	return (
		<>
			<input ref={inputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onSelect} data-testid="document-scan-input" />
			<Button
				type="button"
				variant="outline"
				size="xs"
				loading={scanning}
				disabled={disabled}
				onClick={() => inputRef.current?.click()}
				data-testid="document-scan"
			>
				<ScanLine /> Scan
			</Button>
		</>
	);
}

export function CreateDocumentDialog() {
	const [open, setOpen] = useState(false);
	const createDocument = useCreateDocument();
	const isPending = createDocument.isPending;
	const form = useAppForm({
		schema: createDocumentSchema,
		defaultValues: { name: "" },
	});
	// Opened from a photo ("Add from photo"): fill in what was read.
	useCapture("documents", (capture) => {
		fillFromCapture(form, capture);
		setOpen(true);
	});

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await createDocument.mutateAsync(data);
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
				Add document
			</DialogTrigger>
			<DialogContent>
				<Form {...form}>
					<form onSubmit={onSubmit} className="space-y-5">
						<DialogHeader>
							<DialogTitle>Add document</DialogTitle>
						</DialogHeader>
						<FormField
							control={form.control}
							name="name"
							render={({ field }) => (
								<FormItem className="flex flex-col">
									<div className="flex items-center justify-between gap-2">
										<FormLabel>Name</FormLabel>
										<ScanDocumentButton form={form} disabled={isPending} />
									</div>
									<Input disabled={isPending} placeholder="e.g. Passport" {...field} value={field.value ?? ""} />
									<FormMessage />
								</FormItem>
							)}
						/>
						<DialogFooter>
							<Button type="submit" loading={isPending}>
								Add document
							</Button>
						</DialogFooter>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}

export function EditDocumentDialog({ document }: { document: Document }) {
	const [open, setOpen] = useState(false);
	const editDocument = useEditDocument();
	const isPending = editDocument.isPending;
	const defaults = () => ({
		name: document.name,
		archived: !!document.archivedAt,
	});
	const form = useAppForm({
		schema: editDocumentSchema,
		defaultValues: defaults(),
	});

	const onSubmit = form.handleSubmit(async (data) => {
		try {
			await editDocument.mutateAsync({ id: document.id, input: data });
			setOpen(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	});

	// Keep the prefilled value in sync with the latest document, but never while the
	// dialog is open — a background refetch must not clobber an in-progress rename.
	useEffect(() => {
		if (open) return;
		form.reset(defaults());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [document, open]);

	return (
		<Dialog
			open={open}
			onOpenChange={(newOpen) => {
				if (!newOpen) {
					form.reset(defaults());
					setOpen(false);
				} else {
					setOpen(true);
				}
			}}
		>
			<DialogTrigger render={<Button size="icon-sm" variant="ghost" aria-label={`Edit ${document.name}`} title="Edit" />}>
				<Pencil />
			</DialogTrigger>
			<DialogContent>
				<Form {...form}>
					<form onSubmit={onSubmit} className="space-y-5">
						<DialogHeader>
							<DialogTitle>Edit document</DialogTitle>
						</DialogHeader>
						<FormField
							control={form.control}
							name="name"
							render={({ field }) => (
								<FormItem className="flex flex-col">
									<FormLabel>Name</FormLabel>
									<Input disabled={isPending} placeholder="e.g. Passport" {...field} value={field.value ?? ""} />
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="archived"
							render={({ field }) => <ArchivedCheckbox checked={!!field.value} onCheckedChange={field.onChange} disabled={isPending} />}
						/>
						<GoesWithField recordId={document.id} />
						<DialogFooter>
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

export function DeleteDocumentDialog({ document }: { document: Document }) {
	const [open, setOpen] = useState(false);
	const deleteDocument = useDeleteDocument();
	const isPending = deleteDocument.isPending;
	const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		try {
			await deleteDocument.mutateAsync(document.id);
			setOpen(false);
		} catch {
			// onError toast already shown; keep the dialog open for a retry.
		}
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					<Button
						size="icon-sm"
						variant="ghost"
						className="hover:text-destructive hover:bg-destructive/10"
						aria-label={`Delete ${document.name}`}
						title="Delete"
					/>
				}
			>
				<Trash />
			</DialogTrigger>
			<DialogContent render={<form onSubmit={onSubmit} />}>
				<DialogHeader>
					<DialogTitle>Delete {document.name}?</DialogTitle>
					<DialogDescription>This can’t be undone.</DialogDescription>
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
