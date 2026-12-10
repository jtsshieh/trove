"use client";

import { Check, Layers, Search, Trash2, X } from "lucide-react";
import { Reorder, useReducedMotion } from "motion/react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { FilterChips } from "@/components/filter-chips";
import { PlaceBadge } from "@/components/places/place-filter";
import { Tile, TileBadge, useTileListClass, type TileContent } from "@/components/tile";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EssentialKind, TileStyle } from "@/generated/prisma/enums";
import { canDecant } from "@/lib/liquids-compliance";
import { GLIDE, INSTANT } from "@/lib/motion";
import { decantPhrase } from "@/lib/packing-gear-tile";

import { usePlaceLabel } from "../../[tripId]/_components/place-label";
import { pickKey, type EssentialItemCatalog, type EssentialItemPickOption } from "../../[tripId]/_data/essential-catalog";
import { essentialTileContent, resolveEssentialItem } from "../../[tripId]/_data/essential-item";
import { DecantPopover, type BoardBottle } from "../../[tripId]/essentials/decant-picker";
import type { EssentialGroupWithItems } from "../_data/api";
import { useCreateEssentialGroup, useEditEssentialGroup } from "../_data/mutations";
import { KIND_ICON, KINDS } from "./kinds";
import { TemplateCover } from "./template-cover";

type Filter = "all" | EssentialKind;

/** One item the editor can offer or show: what to save, and how to draw it. */
interface Pick {
	key: string;
	kind: EssentialKind;
	itemId: string;
	/** Whose place to badge; none for the template's archived items. */
	placedItemId: string | null;
	content: TileContent & { label: string };
	/** A toiletry that can go in a travel bottle. */
	decantable?: EssentialItemPickOption["decantable"];
}

/** A template item's travel bottle, and how much goes in. */
type Decant = { containerId: string; fillMl: number | null };

/** "in 89 mL bottle · 60 mL": the bottle a template's toiletry goes in, and how much. */
function decantLine({ bottle, fillMl }: { bottle: BoardBottle; fillMl: number | null }) {
	return [decantPhrase(bottle), fillMl ? `${Math.round(fillMl)} mL` : null].filter(Boolean).join(" · ");
}

/** A picked toiletry's tile names its bottle under it, the way a trip's does. */
function withDecant(pick: Pick, at: { bottle: BoardBottle; fillMl: number | null } | null): TileContent {
	if (!at) return pick.content;
	return { ...pick.content, subtitle: decantLine(at) };
}

/** "Bathroom & Electronics": a name from the items' apps, for when the user doesn't give one. */
function autoTemplateName(picks: Pick[]): string {
	const labels = KINDS.filter((k) => picks.some((p) => p.kind === k.kind)).map((k) => k.label);
	if (labels.length === 0) return "Template";
	return labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} & ${labels.at(-1)}`;
}

/**
 * Every pick the editor knows, by key: the catalog, plus the template's own items
 * the catalog no longer offers (archived ones), so saving the template keeps them.
 */
function usePicks(catalog: EssentialItemCatalog, template: EssentialGroupWithItems | undefined) {
	const placeLabel = usePlaceLabel();
	return useMemo(() => {
		const byKey = new Map<string, Pick>();
		for (const o of [...catalog.bathroom, ...catalog.electronic, ...catalog.document, ...catalog.gear]) {
			// Bathroom picks read "Product · Variant": the product on top, the variant under it.
			const [title, ...rest] = o.name.split(" · ");
			byKey.set(o.key, {
				key: o.key,
				kind: o.kind,
				itemId: o.itemId,
				placedItemId: o.placedItemId,
				decantable: o.decantable,
				content: {
					title,
					subtitle: rest.join(" · ") || undefined,
					label: placeLabel(o.name, o.placedItemId),
					imageKey: o.imageKey,
					fallbackIcon: KIND_ICON[o.kind],
				},
			});
		}
		for (const row of template?.items ?? []) {
			const item = resolveEssentialItem(row);
			const key = pickKey(item.kind, item.itemId);
			if (byKey.has(key)) continue;
			const product = row.variant?.item.bathroomProduct;
			byKey.set(key, {
				key,
				kind: item.kind,
				itemId: item.itemId,
				placedItemId: null,
				decantable:
					row.variant && product && canDecant(row.variant.item.nature, product.form) ? { form: product.form!, capacityMl: row.variant.capacityMl } : undefined,
				content: { ...essentialTileContent(item, KIND_ICON[item.kind]), label: item.name },
			});
		}
		return byKey;
	}, [catalog, template, placeLabel]);
}

interface TemplateEditorDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Omit to create; pass to edit an existing template. */
	template?: EssentialGroupWithItems;
	catalog: EssentialItemCatalog;
	/** The user's travel bottles, which the template's toiletries can be decanted into. */
	bottles: BoardBottle[];
	/** Edit mode: ask to delete this template (the parent owns the confirmation). */
	onDelete?: (template: EssentialGroupWithItems) => void;
}

/**
 * Build a template, like an outfit: tap items from your bathroom, electronics,
 * documents and gear on the left (search, filter by app) and watch the bundle
 * assemble on the right, where items can be dragged into order or removed. The
 * name is optional: leave it and the template is named after its apps.
 */
export function TemplateEditorDialog({ open, onOpenChange, template, catalog, bottles, onDelete }: TemplateEditorDialogProps) {
	const isEdit = Boolean(template);
	const reduce = useReducedMotion();
	const createGroup = useCreateEssentialGroup();
	const editGroup = useEditEssentialGroup();
	const pending = createGroup.isPending || editGroup.isPending;
	const tileList = useTileListClass(true);

	const [name, setName] = useState("");
	const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
	// Each toiletry's travel bottle, by pick key; none for one that isn't decanted.
	const [decants, setDecants] = useState<Record<string, Decant>>({});
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<Filter>("all");
	const searchRef = useRef<HTMLInputElement>(null);

	// Seed the form whenever the dialog opens (or its target template changes).
	const [seededFor, setSeededFor] = useState<{ open: boolean; template: typeof template } | null>(null);
	if (seededFor?.open !== open || seededFor.template !== template) {
		setSeededFor({ open, template });
		if (open) {
			setName(template?.name ?? "");
			const seeded: Record<string, Decant> = {};
			setSelectedKeys(
				template?.items.map((row) => {
					const { kind, itemId } = resolveEssentialItem(row);
					const key = pickKey(kind, itemId);
					if (row.decantContainerId) seeded[key] = { containerId: row.decantContainerId, fillMl: row.fillMl };
					return key;
				}) ?? [],
			);
			setDecants(seeded);
			setQuery("");
			setFilter("all");
		}
	}

	/** Copies of each bottle holding something in this template, but for `key`'s own. */
	const takenBesides = (key: string) => {
		const taken = new Map<string, number>();
		for (const k of selectedKeys) {
			const bottle = decants[k]?.containerId;
			if (k !== key && bottle) taken.set(bottle, (taken.get(bottle) ?? 0) + 1);
		}
		return taken;
	};
	const bottleOf = (key: string) => {
		const decant = decants[key];
		const bottle = decant ? bottles.find((b) => b.id === decant.containerId) : null;
		return bottle && decant ? { bottle, fillMl: decant.fillMl } : null;
	};
	const setDecant = (key: string, decant: Decant | null) => setDecants(({ [key]: _old, ...rest }) => (decant ? { ...rest, [key]: decant } : rest));

	/** The bottle chooser for a picked toiletry: it changes the template being edited, saved with it. */
	const decantPopover = (pick: Pick) =>
		pick.decantable && (
			<DecantPopover
				id={`template-${pick.key}`}
				productName={pick.content.title}
				form={pick.decantable.form}
				productMl={pick.decantable.capacityMl}
				current={decants[pick.key] ?? null}
				bottles={bottles}
				taken={takenBesides(pick.key)}
				hint="Each trip that imports this template starts with it in this bottle."
				pending={pending}
				onSave={async ({ containerId, fillMl }) => setDecant(pick.key, containerId ? { containerId, fillMl } : null)}
			/>
		);

	const byKey = usePicks(catalog, template);
	const selected = selectedKeys.map((key) => byKey.get(key)).filter((pick): pick is Pick => Boolean(pick));
	const suggestedName = autoTemplateName(selected);

	const offered: Record<EssentialKind, Pick[]> = useMemo(
		() => ({
			[EssentialKind.Bathroom]: catalog.bathroom.map((o) => byKey.get(o.key)!),
			[EssentialKind.Electronic]: catalog.electronic.map((o) => byKey.get(o.key)!),
			[EssentialKind.Document]: catalog.document.map((o) => byKey.get(o.key)!),
			[EssentialKind.Gear]: catalog.gear.map((o) => byKey.get(o.key)!),
		}),
		[catalog, byKey],
	);
	const counts = useMemo(() => {
		const map = { all: 0 } as Record<Filter, number>;
		for (const k of KINDS) {
			map[k.kind] = offered[k.kind].length;
			map.all += offered[k.kind].length;
		}
		return map;
	}, [offered]);

	const q = query.trim().toLowerCase();
	const groups = KINDS.filter((k) => filter === "all" || k.kind === filter)
		.map((k) => ({ ...k, picks: q ? offered[k.kind].filter((p) => p.content.label.toLowerCase().includes(q)) : offered[k.kind] }))
		.filter((g) => g.picks.length > 0);

	function toggle(key: string) {
		if (pending) return;
		setSelectedKeys((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
	}

	function close() {
		if (pending) return;
		onOpenChange(false);
	}

	async function save() {
		if (selected.length === 0) {
			toast.error("Pick at least one item");
			return;
		}
		const finalName = name.trim() || suggestedName;
		// A toiletry says which bottle it's in, or that it's in none.
		const items = selected.map((p) => ({ kind: p.kind, itemId: p.itemId, ...(p.decantable && { decant: decants[p.key] ?? null }) }));
		try {
			if (template) {
				await editGroup.mutateAsync({ id: template.id, input: { name: finalName, items } });
				toast.success("Template updated");
			} else {
				await createGroup.mutateAsync({ name: finalName, items });
				toast.success("Template created");
			}
			onOpenChange(false);
		} catch {
			/* onError toast already shown; keep the dialog open for a retry */
		}
	}

	const spring = reduce ? INSTANT : GLIDE;

	return (
		<Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
			<DialogContent
				className="flex h-[min(92dvh,780px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl"
				data-testid="template-editor"
				// Land in search with a keyboard/mouse; on touch, don't summon the keyboard.
				initialFocus={() => (window.matchMedia("(pointer: coarse)").matches ? false : searchRef.current)}
			>
				<header className="flex flex-col gap-1 border-b px-4 pt-4 pr-12 pb-3">
					<DialogTitle className="text-eyebrow text-brand-ink">{isEdit ? "Edit template" : "New template"}</DialogTitle>
					<DialogDescription className="sr-only">Pick the items you always pack together; the name is optional.</DialogDescription>
					<input
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder={suggestedName}
						aria-label="Template name"
						disabled={pending}
						className="text-title placeholder:text-foreground/35 w-full min-w-0 rounded-md bg-transparent outline-none focus-visible:shadow-[var(--focus-ring)]"
					/>
				</header>

				<div className="flex min-h-0 flex-1 flex-col sm:flex-row">
					{/* Everything you own */}
					<section aria-label="Your items" className="flex min-h-0 flex-1 flex-col">
						<div className="flex flex-wrap items-center gap-2 px-4 pt-3 pb-2">
							<div className="relative min-w-40 flex-1">
								<Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
								<Input
									ref={searchRef}
									value={query}
									onChange={(e) => setQuery(e.target.value)}
									placeholder="Search your items"
									aria-label="Search your items"
									className="pl-8"
								/>
							</div>
							<FilterChips
								label="App"
								value={filter}
								onValueChange={setFilter}
								className="w-full sm:w-auto"
								options={[
									{ value: "all" as Filter, label: "All", count: counts.all },
									...KINDS.filter((k) => counts[k.kind] > 0).map((k) => ({ value: k.kind as Filter, label: k.label, count: counts[k.kind] })),
								]}
							/>
						</div>
						<div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
							{groups.length === 0 ? (
								<p className="text-body text-muted-foreground py-10 text-center">
									{counts.all === 0 ? "Nothing to pick yet. Add bathroom, electronics, documents or gear first." : "Nothing matches."}
								</p>
							) : (
								<div className="flex flex-col gap-5 pt-1">
									{groups.map((group) => (
										<div key={group.kind} className="flex flex-col gap-2">
											<h3 className="text-eyebrow text-muted-foreground flex items-center gap-1.5">
												{group.label}
												<span className="text-brand-ink/70 tabular-nums">{group.picks.length}</span>
											</h3>
											<div className={tileList}>
												{group.picks.map((pick) => {
													const position = selectedKeys.indexOf(pick.key);
													const on = position !== -1;
													return (
														<Tile
															key={pick.key}
															content={pick.content}
															isDropTarget={on}
															role="button"
															tabIndex={0}
															aria-pressed={on}
															aria-label={pick.content.label}
															aria-disabled={pending || undefined}
															data-testid="template-picker-item"
															data-name={pick.content.label}
															onClick={() => toggle(pick.key)}
															onKeyDown={(e) => {
																if (e.key !== "Enter" && e.key !== " ") return;
																e.preventDefault();
																toggle(pick.key);
															}}
															className="cursor-pointer outline-none focus-visible:shadow-[var(--shadow-raised),var(--focus-ring)] active:cursor-pointer"
															badges={
																<>
																	{pick.placedItemId && <PlaceBadge itemId={pick.placedItemId} />}
																	{on && <TileBadge tone="brand">{position + 1}</TileBadge>}
																</>
															}
														/>
													);
												})}
											</div>
										</div>
									))}
								</div>
							)}
						</div>
					</section>

					{/* The bundle, desktop: the ordered items. */}
					<aside aria-label="The template" className="bg-brand-subtle/40 hidden min-h-0 w-80 shrink-0 flex-col gap-3 overflow-y-auto border-l p-4 sm:flex">
						<div className="flex items-center justify-between">
							<h3 className="text-heading">The template</h3>
							<span className="text-meta text-brand-ink tabular-nums">
								{selected.length} {selected.length === 1 ? "item" : "items"}
							</span>
						</div>

						{selected.length === 0 ? (
							<p className="text-meta text-muted-foreground border-brand/30 flex items-center gap-2 rounded-xl border border-dashed px-3 py-4">
								<Layers className="text-brand size-4 shrink-0" /> Tap items to add them.
							</p>
						) : (
							<Reorder.Group axis="y" values={selectedKeys} onReorder={setSelectedKeys} className="flex flex-col gap-1.5" data-testid="template-items">
								{selected.map((pick) => (
									<Reorder.Item
										key={pick.key}
										value={pick.key}
										layout={reduce ? undefined : true}
										transition={spring}
										initial={reduce ? false : { opacity: 0, x: 12 }}
										animate={{ opacity: 1, x: 0 }}
										className="touch-none"
									>
										<Tile
											content={withDecant(pick, bottleOf(pick.key))}
											variant={TileStyle.Rows}
											data-testid="template-item"
											data-name={pick.content.label}
											actions={
												<>
													{decantPopover(pick)}
													<Button
														type="button"
														variant="ghost"
														size="icon-xs"
														aria-label={`Remove ${pick.content.label}`}
														onClick={() => toggle(pick.key)}
														disabled={pending}
													>
														<X />
													</Button>
												</>
											}
										/>
									</Reorder.Item>
								))}
							</Reorder.Group>
						)}
					</aside>

					{/* The bundle, phone: a strip of what's picked, in order. */}
					<div className="bg-brand-subtle/50 border-t px-3 py-2 sm:hidden" aria-label="The template">
						{selected.length === 0 ? (
							<p className="text-meta text-muted-foreground py-2 text-center">Tap items to build the template</p>
						) : (
							<Reorder.Group axis="x" values={selectedKeys} onReorder={setSelectedKeys} className="flex gap-2 overflow-x-auto py-1">
								{selected.map((pick) => (
									<Reorder.Item key={pick.key} value={pick.key} transition={spring} className="relative shrink-0 touch-none">
										<TemplateCover
											items={[{ id: pick.key, imageKey: pick.content.imageKey ?? null, icon: KIND_ICON[pick.kind] }]}
											fallbackIcon={KIND_ICON[pick.kind]}
											className="size-12 rounded-lg shadow-(--shadow-card)"
										/>
										<button
											type="button"
											aria-label={`Remove ${pick.content.label}`}
											onPointerDown={(e) => e.stopPropagation()}
											onClick={() => toggle(pick.key)}
											className="bg-foreground/75 absolute -top-1 -right-1 grid size-5 place-items-center rounded-full text-white"
										>
											<X className="size-3" />
										</button>
									</Reorder.Item>
								))}
							</Reorder.Group>
						)}
						{/* A phone has no room for the bottle on each thumbnail: the toiletries that can go in one, under the strip. */}
						{selected.some((p) => p.decantable) && (
							<ul aria-label="Travel bottles" className="flex flex-col gap-1 pt-1">
								{selected
									.filter((p) => p.decantable)
									.map((pick) => {
										const at = bottleOf(pick.key);
										return (
											<li key={pick.key} className="text-meta flex min-w-0 items-center gap-2" data-testid="template-decant-row" data-name={pick.content.label}>
												<span className="min-w-0 flex-1 truncate">
													<span className="font-medium">{pick.content.title}</span>
													<span className="text-muted-foreground"> · {at ? decantLine(at) : "full size"}</span>
												</span>
												{decantPopover(pick)}
											</li>
										);
									})}
							</ul>
						)}
					</div>
				</div>

				<DialogFooter className="mx-0 mb-0 rounded-none sm:justify-between">
					{template && onDelete ? (
						<Button type="button" variant="destructive" disabled={pending} onClick={() => onDelete(template)}>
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
							{isEdit ? "Save" : selected.length > 0 ? `Create template · ${selected.length}` : "Create template"}
						</Button>
					</div>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
