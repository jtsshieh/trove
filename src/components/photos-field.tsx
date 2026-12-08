"use client";

import { ArrowLeft, ArrowRight, ImageOff, Loader2, Pencil, Plus, ScanLine, Star, Upload, X } from "lucide-react";
import { Reorder } from "motion/react";
import { useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import { ImageEditorDialog } from "@/components/image-editor-dialog";
import { PhotoLabelSelect } from "@/components/photo-label-select";
import { Button } from "@/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage, type AppForm } from "@/components/ui/form";
import { uploadImageFile } from "@/lib/image-pipeline";
import { imageSrc } from "@/lib/images";
import type { ItemImageInput } from "@/lib/item-images";
import { cn } from "@/lib/utils";

/**
 * Reads an item's primary photo with the LLM and prefills the form: `run` returns
 * the suggestion, and each name in `fields` is copied into the form when present.
 */
export interface PhotoScan {
	run: (imageKey: string) => Promise<{ suggestion: unknown }>;
	fields: readonly string[];
}

/**
 * The piece's photos: a large view of the selected one over a strip of thumbnails.
 * The first photo is the primary one every tile and board shows; drag a thumbnail
 * (or use the arrows) to reorder. Each photo can carry a label ("Front", "Back").
 * Uploads happen immediately; "Edit" opens the image editor (crop, erase a hanger,
 * remove background). With `scan`, "Scan a photo" fills the form from the primary.
 */
export function PhotosField({ form, disabled, scan, className }: { form: AppForm<any>; disabled: boolean; scan?: PhotoScan; className?: string }) {
	const inputRef = useRef<HTMLInputElement>(null);
	// Original files for photos uploaded in this session, so edits start from full
	// quality rather than the stored, downscaled copy.
	const files = useRef(new Map<string, File>());
	const [selected, setSelected] = useState(0);
	const [busy, setBusy] = useState(false);
	const [editing, setEditing] = useState(false);
	const [scanning, setScanning] = useState(false);
	const images = (form.watch("images") ?? []) as ItemImageInput[];
	const primaryKey = images[0]?.key;

	async function onScan() {
		if (!primaryKey || !scan) return;
		setScanning(true);
		try {
			const res = await scan.run(primaryKey);
			const suggestion = res.suggestion as Record<string, unknown> | null | undefined;
			if (!suggestion) {
				toast.error("Couldn't read that photo. Fill it in manually.");
				return;
			}
			for (const name of scan.fields) {
				const value = suggestion[name];
				if (value !== undefined && value !== null && value !== "") form.setValue(name as never, value as never);
			}
			toast.success("Scanned. Check the details.");
		} catch {
			toast.error("Scan failed");
		} finally {
			setScanning(false);
		}
	}

	return (
		<FormField
			control={form.control}
			name="images"
			render={({ field }) => {
				const value = (field.value ?? []) as ItemImageInput[];
				const index = Math.min(selected, Math.max(0, value.length - 1));
				const current = value[index];
				const set = (next: ItemImageInput[]) => field.onChange(next);

				async function upload(toUpload: File[], replaceAt?: number) {
					setBusy(true);
					try {
						const keys = await Promise.all(toUpload.map((f) => uploadImageFile(f)));
						keys.forEach((key, i) => files.current.set(key, toUpload[i]));
						const latest = (form.getValues().images ?? []) as ItemImageInput[];
						if (replaceAt !== undefined) {
							set(latest.map((img, i) => (i === replaceAt ? { ...img, key: keys[0] } : img)));
						} else {
							set([...latest, ...keys.map((key) => ({ key, label: null }))]);
							setSelected(latest.length);
						}
					} catch {
						toast.error("Upload failed");
					} finally {
						setBusy(false);
					}
				}

				function onSelect(event: ChangeEvent<HTMLInputElement>) {
					const picked = [...(event.target.files ?? [])];
					event.target.value = "";
					if (picked.length) void upload(picked);
				}

				function move(from: number, to: number) {
					if (to < 0 || to >= value.length) return;
					const next = [...value];
					const [img] = next.splice(from, 1);
					next.splice(to, 0, img);
					set(next);
					setSelected(to);
				}

				function remove(at: number) {
					set(value.filter((_, i) => i !== at));
					setSelected(Math.max(0, at - 1));
				}

				function relabel(label: string | null) {
					set(value.map((img, i) => (i === index ? { ...img, label } : img)));
				}

				return (
					<FormItem className={cn("flex flex-col gap-2 sm:w-56 sm:shrink-0", className)}>
						<FormLabel className="sr-only">Photos</FormLabel>
						<FormControl>
							<div className="flex flex-col gap-2.5">
								<div className="relative aspect-square w-full overflow-hidden rounded-xl bg-brand-subtle text-brand shadow-[inset_0_0_0_0.5px_color-mix(in_oklch,var(--brand)_25%,transparent)]">
									<button
										type="button"
										onClick={() => (current ? setEditing(true) : inputRef.current?.click())}
										disabled={busy || disabled}
										aria-label={current ? "Edit photo" : "Add photo"}
										className="group block size-full"
									>
										{current ? (
											// eslint-disable-next-line @next/next/no-img-element
											<img src={imageSrc(current.key)} alt="" className="size-full object-cover" />
										) : (
											<div className="flex size-full flex-col items-center justify-center gap-2">
												<ImageOff className="size-7 opacity-50" />
												<span className="text-meta text-brand-ink">No photo yet</span>
											</div>
										)}
										{current && !busy && (
											<div className="absolute inset-0 grid place-content-center bg-background/0 text-foreground/0 transition-colors group-hover:bg-background/40 group-hover:text-foreground">
												<Pencil className="size-6" />
											</div>
										)}
									</button>
									{current?.label && (
										<span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-background/85 px-2 py-0.5 text-meta text-foreground shadow-(--shadow-card)">
											{current.label}
										</span>
									)}
									{busy && (
										<div className="bg-background/60 absolute inset-0 grid place-content-center">
											<Loader2 className="size-6 animate-spin" />
										</div>
									)}
									{current && !busy && (
										<Button
											type="button"
											size="icon-sm"
											variant="secondary"
											className="absolute top-2 right-2 z-10"
											onClick={() => remove(index)}
											disabled={disabled}
											aria-label="Remove photo"
										>
											<X />
										</Button>
									)}
								</div>

								{value.length > 0 && (
									<Reorder.Group
										axis="x"
										values={value.map((img) => img.key)}
										onReorder={(keys) => {
											const byKey = new Map(value.map((img) => [img.key, img]));
											const selectedKey = current?.key;
											set(keys.map((k) => byKey.get(k)!));
											setSelected(Math.max(0, keys.indexOf(selectedKey ?? "")));
										}}
										className="flex flex-wrap gap-1.5"
										aria-label="Photos, in order. The first is the main photo."
									>
										{value.map((img, i) => (
											<Reorder.Item key={img.key} value={img.key} className="relative touch-none">
												<button
													type="button"
													onClick={() => setSelected(i)}
													aria-label={`Photo ${i + 1}${img.label ? `, ${img.label}` : ""}${i === 0 ? ", main" : ""}`}
													aria-pressed={i === index}
													className={cn(
														"block size-11 overflow-hidden rounded-lg bg-brand-subtle shadow-(--shadow-card) transition-shadow duration-(--dur-fast)",
														i === index && "shadow-[0_0_0_2px_var(--brand),var(--shadow-card)]",
													)}
												>
													{/* eslint-disable-next-line @next/next/no-img-element */}
													<img src={imageSrc(img.key)} alt="" draggable={false} className="pointer-events-none size-full object-cover" />
												</button>
												{i === 0 && value.length > 1 && (
													<Star aria-hidden className="pointer-events-none absolute -top-1 -right-1 size-3.5 fill-brand text-brand" />
												)}
											</Reorder.Item>
										))}
										<button
											type="button"
											onClick={() => inputRef.current?.click()}
											disabled={busy || disabled}
											aria-label="Add photos"
											className="grid size-11 place-content-center rounded-lg text-brand-ink shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--brand)_30%,transparent)] transition-colors hover:bg-brand-subtle disabled:opacity-50"
										>
											<Plus className="size-4" />
										</button>
									</Reorder.Group>
								)}

								{current && (
									<div className="flex items-center gap-1.5">
										<PhotoLabelSelect value={current.label ?? null} onValueChange={relabel} disabled={disabled} className="flex-1" />
										{value.length > 1 && (
											<>
												<Button
													type="button"
													size="icon-sm"
													variant="ghost"
													onClick={() => move(index, index - 1)}
													disabled={disabled || index === 0}
													aria-label="Move photo earlier"
												>
													<ArrowLeft />
												</Button>
												<Button
													type="button"
													size="icon-sm"
													variant="ghost"
													onClick={() => move(index, index + 1)}
													disabled={disabled || index === value.length - 1}
													aria-label="Move photo later"
												>
													<ArrowRight />
												</Button>
											</>
										)}
									</div>
								)}

								<input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={onSelect} />
								<div className="flex flex-wrap gap-1.5">
									<Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()} disabled={busy || disabled}>
										<Upload /> {value.length ? "Add more" : "Add photo"}
									</Button>
									<Button
										type="button"
										size="sm"
										variant="ghost"
										onClick={() => setEditing(true)}
										disabled={!current || busy || disabled}
										title="Crop, erase a hanger, or remove the background"
									>
										<Pencil /> Edit
									</Button>
								</div>
								{scan && (
									<Button
										type="button"
										variant="outline"
										size="sm"
										className="w-full"
										loading={scanning}
										disabled={!primaryKey || disabled || busy}
										onClick={onScan}
									>
										<ScanLine /> Scan a photo
									</Button>
								)}
								<ImageEditorDialog
									open={editing}
									onOpenChange={setEditing}
									file={current ? (files.current.get(current.key) ?? null) : null}
									src={current && !files.current.has(current.key) ? imageSrc(current.key) : null}
									onApply={(edited) => void upload([edited], index)}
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
