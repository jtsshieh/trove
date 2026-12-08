"use client";

import { Check, GripVertical, ImageUp, RotateCcw, Search, Shirt, Trash2, X } from "lucide-react";
import { AnimatePresence, motion, Reorder, useReducedMotion } from "motion/react";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import { PieceThumb } from "@/app/(app)/closet/clothing/_components/piece-thumb";
import type { ClothingTypeWithClothes } from "@/app/(app)/closet/clothing/_data/api";
import { FilterChips } from "@/components/filter-chips";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { generateClothingName } from "@/lib/generate-clothing-name";
import { uploadImageFile } from "@/lib/image-pipeline";
import { imageSrc } from "@/lib/images";
import { GLIDE, INSTANT, POP } from "@/lib/motion";
import { cn } from "@/lib/utils";

import type { OutfitWithItems } from "../_data/fetchers";
import { useAddOutfitItem, useCreateOutfit, useEditOutfit, useRemoveOutfitItem } from "../_data/mutations";
import { CoverComposer, useCoverArrangement } from "./cover-composer";
import { OutfitMontage } from "./outfit-montage";
import { primaryImageKey, type ClothingWithImages } from "@/lib/item-images";

type Category = "all" | "Top" | "Bottom" | "Shoes" | "Accessory";

const CATEGORIES: { value: Category; label: string }[] = [
	{ value: "all", label: "All" },
	{ value: "Top", label: "Tops" },
	{ value: "Bottom", label: "Bottoms" },
	{ value: "Shoes", label: "Shoes" },
	{ value: "Accessory", label: "Accessories" },
];

/** "Hoodie, Chinos & Sneakers": a name from the pieces' types, for when the user doesn't give one. */
export function autoOutfitName(pieces: ClothingWithImages[]): string {
	const types = [...new Set(pieces.map((p) => p.typeName))];
	if (types.length === 0) return "Outfit";
	const shown = types.slice(0, 3);
	if (types.length > 3) return `${shown.join(", ")} +${types.length - 3}`;
	return shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(", ")} & ${shown.at(-1)}`;
}

interface OutfitEditorDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Omit to create; pass to edit an existing outfit. */
	outfit?: OutfitWithItems;
	wardrobe: ClothingTypeWithClothes[];
	/** Edit mode: ask to delete this outfit (the parent owns the confirmation). */
	onDelete?: (outfit: OutfitWithItems) => void;
}

/**
 * Build an outfit: tap pieces in the wardrobe on the left (search, filter by
 * Tops / Bottoms / Accessories) and watch the look assemble on the right, where
 * pieces can be dragged into order or removed. The name is optional: leave it
 * and the outfit is named after its pieces. A cover is composed from the pieces'
 * photos automatically; arrange it or upload one if you like.
 */
export function OutfitEditorDialog({ open, onOpenChange, outfit, wardrobe, onDelete }: OutfitEditorDialogProps) {
	const isEdit = Boolean(outfit);
	const reduce = useReducedMotion();
	const createOutfit = useCreateOutfit();
	const editOutfit = useEditOutfit();
	const addOutfitItem = useAddOutfitItem();
	const removeOutfitItem = useRemoveOutfitItem();
	const [saving, setSaving] = useState(false);
	const pending = saving || createOutfit.isPending || editOutfit.isPending;

	const [name, setName] = useState("");
	const [imageKey, setImageKey] = useState<string | null>(null);
	const [selectedIds, setSelectedIds] = useState<string[]>([]);
	const [query, setQuery] = useState("");
	const [category, setCategory] = useState<Category>("all");
	const [uploading, setUploading] = useState(false);
	const uploadRef = useRef<HTMLInputElement>(null);
	const searchRef = useRef<HTMLInputElement>(null);

	// Seed the form whenever the dialog opens (or its target outfit changes).
	const [seededFor, setSeededFor] = useState<{ open: boolean; outfit: typeof outfit } | null>(null);
	if (seededFor?.open !== open || seededFor.outfit !== outfit) {
		setSeededFor({ open, outfit });
		if (open) {
			setName(outfit?.name ?? "");
			setImageKey(outfit?.imageKey ?? null);
			setSelectedIds(outfit?.items.map((item) => item.clothingId) ?? []);
			setQuery("");
			setCategory("all");
		}
	}

	const categoryOf = useMemo(() => new Map(wardrobe.map((t) => [t.name, t.category as Category])), [wardrobe]);
	const byId = useMemo(() => new Map(wardrobe.flatMap((t) => t.clothes).map((c) => [c.id, c])), [wardrobe]);
	const selected = selectedIds.map((id) => byId.get(id)).filter((piece): piece is ClothingWithImages => Boolean(piece));
	const selectedSet = new Set(selectedIds);
	const arrangement = useCoverArrangement(selected);
	const suggestedName = autoOutfitName(selected);

	const q = query.trim().toLowerCase();
	const groups = wardrobe
		.filter((t) => t.clothes.length > 0 && (category === "all" || t.category === category))
		.map((t) => ({ name: t.name, pieces: q ? t.clothes.filter((c) => generateClothingName(c).toLowerCase().includes(q)) : t.clothes }))
		.filter((g) => g.pieces.length > 0);
	const counts = useMemo(() => {
		const map: Record<Category, number> = { all: 0, Top: 0, Bottom: 0, Shoes: 0, Accessory: 0 };
		for (const t of wardrobe) {
			map.all += t.clothes.length;
			map[t.category as Category] += t.clothes.length;
		}
		return map;
	}, [wardrobe]);

	function toggle(id: string) {
		setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
	}

	async function onUpload(event: ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) return;
		setUploading(true);
		try {
			setImageKey(await uploadImageFile(file));
		} catch {
			toast.error("Upload failed");
		} finally {
			setUploading(false);
		}
	}

	function close() {
		if (pending) return;
		onOpenChange(false);
	}

	async function save() {
		if (selectedIds.length === 0) {
			toast.error("Pick at least one piece");
			return;
		}
		const finalName = name.trim() || suggestedName;
		setSaving(true);
		try {
			// A chosen cover stays; otherwise compose one from the arrangement.
			let cover: string | null = imageKey;
			if (!cover && arrangement.photographed.length > 0) {
				try {
					const composed = await arrangement.compose();
					if (composed) cover = await uploadImageFile(composed);
				} catch {
					/* save without a cover */
				}
			}

			if (!outfit) {
				await createOutfit.mutateAsync({ name: finalName, imageKey: cover ?? undefined, clothingIds: selectedIds });
				onOpenChange(false);
				return;
			}

			await editOutfit.mutateAsync({ id: outfit.id, input: { name: finalName, imageKey: cover } });
			const before = outfit.items.map((item) => item.clothingId);
			const kept = before.filter((id) => selectedSet.has(id));
			const keptInNewOrder = selectedIds.filter((id) => before.includes(id));
			const reordered = kept.some((id, i) => id !== keptInNewOrder[i]);
			// Items append at the end, so a new order is applied by re-adding the
			// pieces in sequence; otherwise just add and remove the difference.
			const toRemove = reordered ? before : before.filter((id) => !selectedSet.has(id));
			const toAdd = reordered ? selectedIds : selectedIds.filter((id) => !before.includes(id));
			await Promise.all(toRemove.map((clothingId) => removeOutfitItem.mutateAsync({ id: outfit.id, clothingId })));
			for (const clothingId of toAdd) await addOutfitItem.mutateAsync({ id: outfit.id, input: { clothingId } });
			onOpenChange(false);
		} catch {
			/* onError toast already shown */
		} finally {
			setSaving(false);
		}
	}

	const spring = reduce ? INSTANT : GLIDE;

	return (
		<Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
			<DialogContent
				className="flex h-[min(92dvh,780px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl"
				data-testid="outfit-editor"
				// Land in search with a keyboard/mouse; on touch, don't summon the keyboard.
				initialFocus={() => (window.matchMedia("(pointer: coarse)").matches ? false : searchRef.current)}
			>
				<header className="flex flex-col gap-1 border-b px-4 pt-4 pb-3 pr-12">
					<DialogTitle className="text-eyebrow text-brand-ink">{isEdit ? "Edit outfit" : "New outfit"}</DialogTitle>
					<DialogDescription className="sr-only">Pick pieces from your wardrobe; the name is optional.</DialogDescription>
					<input
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder={suggestedName}
						aria-label="Outfit name"
						disabled={pending}
						className="w-full min-w-0 rounded-md bg-transparent text-title outline-none placeholder:text-foreground/35 focus-visible:shadow-[var(--focus-ring)]"
					/>
				</header>

				<div className="flex min-h-0 flex-1 flex-col sm:flex-row">
					{/* The wardrobe */}
					<section aria-label="Your wardrobe" className="flex min-h-0 flex-1 flex-col">
						<div className="flex flex-wrap items-center gap-2 px-4 pt-3 pb-2">
							<div className="relative min-w-40 flex-1">
								<Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
								<Input
									value={query}
									onChange={(e) => setQuery(e.target.value)}
									placeholder="Search your wardrobe"
									aria-label="Search your wardrobe"
									className="pl-8"
								/>
							</div>
							<FilterChips
								label="Category"
								value={category}
								onValueChange={setCategory}
								className="w-full sm:w-auto"
								options={CATEGORIES.filter((c) => c.value === "all" || counts[c.value] > 0).map((c) => ({
									value: c.value,
									label: c.label,
									count: counts[c.value],
								}))}
							/>
						</div>
						<div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
							{groups.length === 0 ? (
								<p className="py-10 text-center text-body text-muted-foreground">
									{counts.all === 0 ? "Your wardrobe is empty. Add clothing first." : "Nothing matches."}
								</p>
							) : (
								<div className="flex flex-col gap-5 pt-1">
									{groups.map((group) => (
										<div key={group.name} className="flex flex-col gap-2">
											<h3 className="flex items-center gap-1.5 text-eyebrow text-muted-foreground">
												{group.name}
												{categoryOf.get(group.name) && <span className="text-brand-ink/70 tabular-nums">{group.pieces.length}</span>}
											</h3>
											<div className="grid grid-cols-[repeat(auto-fill,minmax(min(100px,calc(33%-6px)),1fr))] gap-2">
												{group.pieces.map((piece) => {
													const position = selectedIds.indexOf(piece.id);
													const on = position !== -1;
													const label = generateClothingName(piece);
													return (
														<button
															key={piece.id}
															type="button"
															aria-pressed={on}
															aria-label={label}
															data-testid="outfit-picker-piece"
															data-name={label}
															onClick={() => toggle(piece.id)}
															disabled={pending}
															className={cn(
																"group/pick relative flex flex-col overflow-hidden rounded-lg bg-card text-left outline-none select-none",
																"shadow-(--shadow-card) transition-[box-shadow,transform] duration-(--dur-fast) ease-(--ease-out) hover-hover:hover:-translate-y-px hover-hover:hover:shadow-(--shadow-card-hover) focus-visible:shadow-[var(--shadow-card),var(--focus-ring)] active:scale-[0.97]",
																on &&
																	"shadow-[0_0_0_2px_var(--brand),var(--shadow-card)] hover-hover:hover:shadow-[0_0_0_2px_var(--brand),var(--shadow-card-hover)]",
															)}
														>
															<PieceThumb imageKey={primaryImageKey(piece)} color={piece.color} hex={piece.colorHex} className="aspect-square w-full" />
															<span className={cn("line-clamp-2 px-1.5 py-1.5 text-meta leading-tight", on ? "text-brand-ink" : "text-foreground")}>
																{label}
															</span>
															<AnimatePresence>
																{on && (
																	<motion.span
																		key="check"
																		initial={reduce ? false : { scale: 0.3, opacity: 0 }}
																		animate={{ scale: 1, opacity: 1 }}
																		exit={{ scale: 0.3, opacity: 0 }}
																		transition={reduce ? INSTANT : POP}
																		className="raised-accent absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full text-[11px] font-semibold text-primary-foreground tabular-nums"
																	>
																		{position + 1}
																	</motion.span>
																)}
															</AnimatePresence>
														</button>
													);
												})}
											</div>
										</div>
									))}
								</div>
							)}
						</div>
					</section>

					{/* The look, desktop: a live cover + the ordered pieces. */}
					<aside aria-label="The look" className="hidden min-h-0 w-80 shrink-0 flex-col gap-3 overflow-y-auto border-l bg-brand-subtle/40 p-4 sm:flex">
						<div className="flex items-center justify-between">
							<h3 className="text-heading">The look</h3>
							<span className="text-meta text-brand-ink tabular-nums">
								{selected.length} {selected.length === 1 ? "piece" : "pieces"}
							</span>
						</div>

						{imageKey ? (
							<div className="flex flex-col gap-2">
								<div className="relative aspect-square overflow-hidden rounded-xl bg-white shadow-[inset_0_0_0_0.5px_color-mix(in_oklch,var(--brand)_25%,rgb(0_0_0/0.1))]">
									{/* eslint-disable-next-line @next/next/no-img-element */}
									<img src={imageSrc(imageKey)} alt="Cover" className="size-full object-contain" />
								</div>
								<Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setImageKey(null)} disabled={pending}>
									<RotateCcw /> {arrangement.photographed.length > 0 ? "Arrange from pieces instead" : "Remove cover"}
								</Button>
							</div>
						) : arrangement.photographed.length > 0 ? (
							<CoverComposer arrangement={arrangement} />
						) : (
							<OutfitMontage
								pieces={selected.map((p) => ({ id: p.id, imageKey: primaryImageKey(p), color: p.color, colorHex: p.colorHex }))}
								className="aspect-square w-full rounded-xl"
							/>
						)}
						{!imageKey && (
							<>
								<input ref={uploadRef} type="file" accept="image/*" className="hidden" onChange={onUpload} />
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="self-start"
									loading={uploading}
									onClick={() => uploadRef.current?.click()}
									disabled={pending}
								>
									{!uploading && <ImageUp />} Use a photo as the cover
								</Button>
							</>
						)}

						{selected.length === 0 ? (
							<p className="flex items-center gap-2 rounded-xl border border-dashed border-brand/30 px-3 py-4 text-meta text-muted-foreground">
								<Shirt className="size-4 shrink-0 text-brand" /> Tap pieces to add them.
							</p>
						) : (
							<Reorder.Group axis="y" values={selectedIds} onReorder={setSelectedIds} className="flex flex-col gap-1.5" data-testid="outfit-look">
								{selected.map((piece) => (
									<Reorder.Item
										key={piece.id}
										value={piece.id}
										layout={reduce ? undefined : true}
										transition={spring}
										initial={reduce ? false : { opacity: 0, x: 12 }}
										animate={{ opacity: 1, x: 0 }}
										className="flex cursor-grab touch-none items-center gap-2 rounded-lg bg-card p-1.5 shadow-(--shadow-card) select-none active:cursor-grabbing"
									>
										<GripVertical aria-hidden className="size-3.5 shrink-0 text-muted-foreground/70" />
										<PieceThumb imageKey={primaryImageKey(piece)} color={piece.color} hex={piece.colorHex} className="size-9 shrink-0 rounded-md" />
										<span className="min-w-0 flex-1 truncate text-label">{generateClothingName(piece)}</span>
										<Button
											type="button"
											variant="ghost"
											size="icon-xs"
											aria-label={`Remove ${generateClothingName(piece)}`}
											onPointerDown={(e) => e.stopPropagation()}
											onClick={() => toggle(piece.id)}
											disabled={pending}
										>
											<X />
										</Button>
									</Reorder.Item>
								))}
							</Reorder.Group>
						)}
					</aside>

					{/* The look, phone: a strip of what's picked, in order. */}
					<div className="border-t bg-brand-subtle/50 px-3 py-2 sm:hidden" aria-label="The look">
						{selected.length === 0 ? (
							<p className="py-2 text-center text-meta text-muted-foreground">Tap pieces to build the look</p>
						) : (
							<Reorder.Group axis="x" values={selectedIds} onReorder={setSelectedIds} className="flex gap-2 overflow-x-auto py-1">
								{selected.map((piece) => (
									<Reorder.Item key={piece.id} value={piece.id} transition={spring} className="relative shrink-0 touch-none">
										<PieceThumb
											imageKey={primaryImageKey(piece)}
											color={piece.color}
											hex={piece.colorHex}
											className="size-12 rounded-lg shadow-(--shadow-card)"
										/>
										<button
											type="button"
											aria-label={`Remove ${generateClothingName(piece)}`}
											onPointerDown={(e) => e.stopPropagation()}
											onClick={() => toggle(piece.id)}
											className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-foreground/75 text-white"
										>
											<X className="size-3" />
										</button>
									</Reorder.Item>
								))}
							</Reorder.Group>
						)}
					</div>
				</div>

				<DialogFooter className="mx-0 mb-0 rounded-none sm:justify-between">
					{outfit && onDelete ? (
						<Button type="button" variant="destructive" disabled={pending} onClick={() => onDelete(outfit)}>
							<Trash2 /> Delete
						</Button>
					) : (
						<span className="hidden sm:block" />
					)}
					<div className="flex flex-col-reverse gap-2 sm:flex-row">
						<Button type="button" variant="outline" disabled={pending} onClick={close} className="max-sm:hidden">
							Cancel
						</Button>
						<Button type="button" loading={pending} disabled={selected.length === 0} onClick={save}>
							{!pending && <Check />}
							{isEdit ? "Save" : selected.length > 0 ? `Create outfit · ${selected.length}` : "Create outfit"}
						</Button>
					</div>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
