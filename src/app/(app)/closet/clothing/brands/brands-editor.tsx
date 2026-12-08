"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { Loader2, Plus, Tag, Trash2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import { toast } from "sonner";

import type { Brand } from "@/generated/prisma/client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { brandLogoSrc } from "@/lib/brand-logos";
import { uploadImageFile } from "@/lib/image-pipeline";
import { GLIDE, INSTANT } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { clothingTypesQueryOptions } from "../_data/queries";
import { useCreateBrand, useDeleteBrand, useEditBrand } from "./_data/mutations";
import { brandsQueryOptions } from "./_data/queries";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Brands, edited in place: type a name and press Enter to add it; click a name to
 * rename it (Enter saves, Esc cancels); the bin asks before deleting and says how
 * many pieces go with it.
 */
export function BrandsEditor() {
	const { data: brands } = useSuspenseQuery(brandsQueryOptions);
	const { data: types } = useSuspenseQuery(clothingTypesQueryOptions);
	const reduce = useReducedMotion();
	const [deleting, setDeleting] = useState<Brand | null>(null);

	// Pieces per brand (rows, not units: deleting the brand deletes the rows).
	const usage = useMemo(() => {
		const map = new Map<string, number>();
		for (const type of types) for (const c of type.clothes) map.set(c.brandName, (map.get(c.brandName) ?? 0) + 1);
		return map;
	}, [types]);

	return (
		<div className="flex w-full max-w-xl flex-col gap-4">
			<AddBrand brands={brands} />

			{brands.length === 0 ? (
				<p className="flex items-center gap-2 px-1 text-body text-muted-foreground">
					<Tag className="size-4 text-brand" /> No brands yet.
				</p>
			) : (
				<ul className="card-surface flex flex-col overflow-hidden rounded-xl p-1" aria-label="Brands">
					<AnimatePresence initial={false}>
						{brands.map((brand) => (
							<motion.li
								key={brand.id}
								layout={!reduce}
								initial={{ opacity: 0, height: 0 }}
								animate={{ opacity: 1, height: "auto" }}
								exit={{ opacity: 0, height: 0 }}
								transition={reduce ? INSTANT : GLIDE}
							>
								<BrandRow brand={brand} brands={brands} pieces={usage.get(brand.name) ?? 0} onDelete={() => setDeleting(brand)} />
							</motion.li>
						))}
					</AnimatePresence>
				</ul>
			)}

			<DeleteBrandDialog brand={deleting} pieces={deleting ? (usage.get(deleting.name) ?? 0) : 0} onClose={() => setDeleting(null)} />
		</div>
	);
}

function AddBrand({ brands }: { brands: Brand[] }) {
	const createBrand = useCreateBrand();
	const [name, setName] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const trimmed = name.trim();
	const duplicate = trimmed !== "" && brands.some((b) => same(b.name, trimmed));

	async function onSubmit(event: FormEvent) {
		event.preventDefault();
		if (!trimmed || duplicate || createBrand.isPending) return;
		try {
			await createBrand.mutateAsync({ name: trimmed });
			setName("");
			inputRef.current?.focus();
		} catch {
			// onError toast already shown; keep the text for a retry.
		}
	}

	return (
		<form onSubmit={onSubmit} className="flex flex-col gap-1.5">
			<div className="flex gap-2">
				<Input
					ref={inputRef}
					value={name}
					onChange={(e) => setName(e.target.value)}
					placeholder="Add a brand"
					aria-label="Add a brand"
					aria-invalid={duplicate || undefined}
					className="h-9"
				/>
				<Button type="submit" size="lg" disabled={!trimmed || duplicate} loading={createBrand.isPending}>
					{!createBrand.isPending && <Plus />} Add
				</Button>
			</div>
			{duplicate && <p className="px-1 text-meta text-destructive">You already have {trimmed}.</p>}
		</form>
	);
}

function BrandRow({ brand, brands, pieces, onDelete }: { brand: Brand; brands: Brand[]; pieces: number; onDelete: () => void }) {
	const editBrand = useEditBrand();
	const [editing, setEditing] = useState(false);
	const [draft, setDraft] = useState(brand.name);
	// Esc cancels, but the blur that follows would otherwise save.
	const cancelled = useRef(false);
	const inputRef = useRef<HTMLInputElement>(null);
	useEffect(() => {
		if (editing) inputRef.current?.focus();
	}, [editing]);

	const trimmed = draft.trim();
	const duplicate = trimmed !== "" && !same(trimmed, brand.name) && brands.some((b) => same(b.name, trimmed));

	function start() {
		cancelled.current = false;
		setDraft(brand.name);
		setEditing(true);
	}

	async function save() {
		if (cancelled.current) return;
		if (!trimmed || trimmed === brand.name || duplicate) {
			setEditing(false);
			return;
		}
		try {
			await editBrand.mutateAsync({ name: brand.name, input: { name: trimmed } });
			setEditing(false);
		} catch {
			// onError toast already shown; stay in edit mode.
		}
	}

	function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		if (event.key === "Enter") {
			event.preventDefault();
			void save();
		} else if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			cancelled.current = true;
			setEditing(false);
		}
	}

	return (
		<div className="group/brand flex min-h-11 items-center gap-2 rounded-lg px-2 transition-colors duration-(--dur-fast) hover-hover:hover:bg-accent/60">
			<BrandLogo brand={brand} />
			{editing ? (
				<Input
					ref={inputRef}
					value={draft}
					onChange={(e) => setDraft(e.target.value)}
					onKeyDown={onKeyDown}
					onBlur={() => void save()}
					onFocus={(e) => e.currentTarget.select()}
					disabled={editBrand.isPending}
					aria-label="Brand name"
					aria-invalid={duplicate || undefined}
					className="h-8 flex-1"
				/>
			) : (
				<button
					type="button"
					onClick={start}
					aria-label={`Rename ${brand.name}`}
					title="Rename"
					className="flex h-8 min-w-0 flex-1 cursor-text items-center rounded-md px-1.5 text-left text-body outline-none focus-visible:shadow-[var(--focus-ring)]"
				>
					<span className="truncate">{brand.name}</span>
				</button>
			)}
			<span className={cn("shrink-0 text-meta tabular-nums", pieces > 0 ? "text-brand-ink" : "text-muted-foreground")}>
				{pieces === 0 ? "Unused" : `${pieces} ${pieces === 1 ? "piece" : "pieces"}`}
			</span>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				onClick={onDelete}
				aria-label={`Delete ${brand.name}`}
				className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive hover-hover:opacity-0 hover-hover:group-hover/brand:opacity-100 hover-hover:focus-visible:opacity-100"
			>
				<Trash2 />
			</Button>
		</div>
	);
}

/**
 * The brand's mark, which shows on its pieces' tiles. Click to upload one; a
 * well-known brand already has a built-in mark, and clearing an upload goes back
 * to it (or to the initial).
 */
function BrandLogo({ brand }: { brand: Brand }) {
	const editBrand = useEditBrand();
	const inputRef = useRef<HTMLInputElement>(null);
	const [busy, setBusy] = useState(false);
	const src = brandLogoSrc(brand);

	async function onSelect(event: ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) return;
		setBusy(true);
		try {
			const logoKey = await uploadImageFile(file);
			await editBrand.mutateAsync({ name: brand.name, input: { logoKey } });
		} catch {
			toast.error("Couldn’t upload the logo");
		} finally {
			setBusy(false);
		}
	}

	return (
		<span className="group/logo relative shrink-0">
			<button
				type="button"
				onClick={() => inputRef.current?.click()}
				disabled={busy}
				aria-label={src ? `Change the ${brand.name} logo` : `Add a ${brand.name} logo`}
				title={src ? "Change logo" : "Add logo"}
				className={cn(
					"grid size-7 place-items-center overflow-hidden rounded-lg outline-none focus-visible:shadow-[var(--focus-ring)]",
					src ? "bg-card p-1 shadow-[0_0_0_0.5px_rgb(0_0_0/0.14)]" : "app-glyph text-label font-semibold text-brand-ink uppercase",
				)}
			>
				{busy ? (
					<Loader2 className="size-3.5 animate-spin" />
				) : src ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={src} alt="" className="size-full object-contain" />
				) : (
					brand.name.charAt(0)
				)}
			</button>
			{brand.logoKey && !busy && (
				<button
					type="button"
					onClick={() => void editBrand.mutateAsync({ name: brand.name, input: { logoKey: null } }).catch(() => {})}
					aria-label={`Remove the ${brand.name} logo`}
					title="Remove logo"
					className="bg-card text-muted-foreground hover:text-destructive hover-hover:opacity-0 hover-hover:group-hover/logo:opacity-100 absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full shadow-[0_0_0_0.5px_rgb(0_0_0/0.2)] focus-visible:opacity-100"
				>
					<X className="size-2.5" />
				</button>
			)}
			<input ref={inputRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={onSelect} />
		</span>
	);
}

function DeleteBrandDialog({ brand, pieces, onClose }: { brand: Brand | null; pieces: number; onClose: () => void }) {
	const deleteBrand = useDeleteBrand();
	// Keep the last brand on screen while the dialog animates out.
	const [shown, setShown] = useState<Brand | null>(brand);
	if (brand && brand !== shown) setShown(brand);

	async function confirm() {
		if (!shown) return;
		try {
			await deleteBrand.mutateAsync(shown.name);
			onClose();
		} catch {
			// onError toast already shown.
		}
	}

	return (
		<Dialog open={brand !== null} onOpenChange={(open) => !open && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Delete {shown?.name}?</DialogTitle>
					<DialogDescription>
						{pieces === 0 ? (
							"No clothes use it."
						) : (
							<>
								This also deletes the{" "}
								<strong className="font-semibold text-foreground">
									{pieces} {pieces === 1 ? "piece" : "pieces"}
								</strong>{" "}
								in your closet from {shown?.name}. Toiletries and electronics keep their item but lose the brand.
							</>
						)}
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<DialogClose render={<Button variant="outline" disabled={deleteBrand.isPending} />}>Keep it</DialogClose>
					<Button variant="destructive" loading={deleteBrand.isPending} onClick={confirm}>
						{pieces === 0 ? "Delete" : `Delete brand and ${pieces} ${pieces === 1 ? "piece" : "pieces"}`}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
