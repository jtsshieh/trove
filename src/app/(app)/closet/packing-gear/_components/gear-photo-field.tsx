"use client";

import { ImageOff, Loader2, Pencil, Upload, X } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import { ImageEditorDialog } from "@/components/image-editor-dialog";
import { Button } from "@/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage, type AppForm } from "@/components/ui/form";
import { uploadImageFile } from "@/lib/image-pipeline";
import { imageSrc } from "@/lib/images";

/**
 * Photo field for luggage and containers. Uploads immediately; Edit opens the
 * image editor (crop, erase, remove background). A thumbnail beside the buttons
 * on a phone, a large square above them on wider screens.
 */
export function GearPhotoField({ form, disabled }: { form: AppForm<any>; disabled: boolean }) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [file, setFile] = useState<File | null>(null);
	const [busy, setBusy] = useState(false);
	const [editing, setEditing] = useState(false);

	async function uploadFile(toUpload: File, onChange: (key: string) => void) {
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
		<FormField
			control={form.control}
			name="imageKey"
			render={({ field }) => {
				function onSelect(event: ChangeEvent<HTMLInputElement>) {
					const selected = event.target.files?.[0];
					if (!selected) return;
					setFile(selected);
					void uploadFile(selected, (key) => field.onChange(key));
					event.target.value = "";
				}

				const canEdit = !!file || !!field.value;

				return (
					<FormItem className="flex flex-col gap-2 sm:w-48 sm:shrink-0">
						<FormLabel className="sr-only">Photo</FormLabel>
						<FormControl>
							<div className="flex gap-3 sm:flex-col">
								<div className="relative aspect-square w-28 shrink-0 overflow-hidden rounded-xl bg-brand-subtle text-brand shadow-[inset_0_0_0_0.5px_color-mix(in_oklch,var(--brand)_25%,transparent)] sm:w-full">
									<button
										type="button"
										onClick={() => canEdit && setEditing(true)}
										disabled={!canEdit || busy || disabled}
										aria-label={canEdit ? "Edit photo" : undefined}
										className="group block size-full"
									>
										{field.value ? (
											// eslint-disable-next-line @next/next/no-img-element
											<img src={imageSrc(field.value)} alt="" className="size-full object-cover" />
										) : (
											<div className="flex size-full flex-col items-center justify-center gap-2">
												<ImageOff className="size-7 opacity-50" />
												<span className="text-meta text-brand-ink">No photo yet</span>
											</div>
										)}
										{canEdit && !busy && (
											<div className="absolute inset-0 grid place-content-center bg-background/0 text-foreground/0 transition-colors group-hover:bg-background/40 group-hover:text-foreground">
												<Pencil className="size-6" />
											</div>
										)}
									</button>
									{busy && (
										<div className="absolute inset-0 grid place-content-center bg-background/60">
											<Loader2 className="size-6 animate-spin" />
										</div>
									)}
									{field.value && !busy && (
										<Button
											type="button"
											size="icon-sm"
											variant="outline"
											className="absolute top-2 right-2 z-10"
											onClick={() => {
												field.onChange(null);
												setFile(null);
											}}
											disabled={disabled}
											aria-label="Remove photo"
										>
											<X />
										</Button>
									)}
								</div>
								<input ref={inputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onSelect} />
								<div className="flex flex-wrap content-start gap-1.5">
									<Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()} disabled={busy || disabled}>
										<Upload /> {field.value ? "Replace" : "Add photo"}
									</Button>
									<Button
										type="button"
										size="sm"
										variant="ghost"
										onClick={() => setEditing(true)}
										disabled={!canEdit || busy || disabled}
										title="Crop, erase, or remove the background"
									>
										<Pencil /> Edit
									</Button>
								</div>
								<ImageEditorDialog
									open={editing}
									onOpenChange={setEditing}
									file={file}
									src={!file && field.value ? imageSrc(field.value) : null}
									onApply={(edited) => {
										setFile(edited);
										void uploadFile(edited, (key) => field.onChange(key));
									}}
								/>
							</div>
						</FormControl>
						<FormMessage />
					</FormItem>
				);
			}}
		/>
	);
}
