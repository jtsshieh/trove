"use client";

import { Plus } from "lucide-react";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { MultiSelectCommand, type MultiSelectGroup } from "@/components/ui/multi-select-command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { OutfitWithItems } from "@/app/(app)/closet/outfits/_data/fetchers";
import { ProvisionSection } from "@/generated/prisma/enums";
import { sortByRank } from "@/lib/dnd/lexorank";
import { generateClothingName } from "@/lib/generate-clothing-name";
import { cn } from "@/lib/utils";
import { firstPieceImageKey, primaryImageKey, type ClothingWithImages } from "@/lib/item-images";

import { usePlaceLabel } from "../../_components/place-label";

type ClosetClothing = ClothingWithImages & { type: { name: string; category: string } };

/** Where an add lands: a day, or one of the day-agnostic lanes. */
export type AddTarget = { section: typeof ProvisionSection.Day; day: Date } | { section: typeof ProvisionSection.Universal | typeof ProvisionSection.Backup };

interface AddPiecesValue {
	closet: ClosetClothing[];
	outfits: OutfitWithItems[];
	add: (targets: AddTarget[], clothingIds: string[], outfitIds: string[]) => Promise<void>;
}

const AddPiecesContext = createContext<AddPiecesValue | null>(null);

export function useAddPieces() {
	return useContext(AddPiecesContext);
}

/** The board provides the wardrobe + outfit templates and how to add them. */
export function AddPiecesProvider({ value, children }: { value: AddPiecesValue; children: ReactNode }) {
	return <AddPiecesContext.Provider value={value}>{children}</AddPiecesContext.Provider>;
}

type Option = { key: string; name: string; imageKey: string | null };

/**
 * The click path onto the board (the closet panel is the drag path): a searchable
 * multi-select of the wardrobe, plus outfit templates when adding to a day. The
 * trigger is passed in so a day's "+" and an empty day's slot open the same picker.
 */
export function AddPieces({ target, label, trigger }: { target: AddTarget; label: string; trigger?: ReactNode }) {
	const ctx = useContext(AddPiecesContext);
	const [open, setOpen] = useState(false);
	const [selected, setSelected] = useState<string[]>([]);
	const [pending, setPending] = useState(false);
	const placeLabel = usePlaceLabel();

	const groups = useMemo<MultiSelectGroup<Option>[]>(() => {
		if (!ctx) return [];
		const byType = new Map<string, ClosetClothing[]>();
		for (const item of ctx.closet) byType.set(item.typeName, [...(byType.get(item.typeName) ?? []), item]);
		const clothes = [...byType.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([heading, items]) => ({
				heading,
				items: sortByRank(items, (i) => i.order).map((c) => ({
					key: `c:${c.id}`,
					name: placeLabel(generateClothingName(c), c.id),
					imageKey: primaryImageKey(c),
				})),
			}));
		if (target.section !== ProvisionSection.Day || ctx.outfits.length === 0) return clothes;
		const outfits = {
			heading: "Outfits",
			items: ctx.outfits.map((o) => ({
				key: `o:${o.id}`,
				name: o.name,
				imageKey: o.imageKey ?? firstPieceImageKey(o.items),
			})),
		};
		return [outfits, ...clothes];
	}, [ctx, target.section, placeLabel]);

	if (!ctx) return null;

	function onOpenChange(next: boolean) {
		setOpen(next);
		if (!next) setSelected([]);
	}

	async function onAdd() {
		if (!ctx) return;
		const clothingIds = selected.filter((k) => k.startsWith("c:")).map((k) => k.slice(2));
		const outfitIds = selected.filter((k) => k.startsWith("o:")).map((k) => k.slice(2));
		setPending(true);
		try {
			await ctx.add([target], clothingIds, outfitIds);
			onOpenChange(false);
		} finally {
			setPending(false);
		}
	}

	return (
		<Popover open={open} onOpenChange={onOpenChange}>
			<PopoverTrigger
				render={
					(trigger as React.ReactElement) ?? (
						<Button size="icon-xs" variant="ghost" aria-label={`Add to ${label}`} title={`Add to ${label}`} className="text-brand-ink hover:bg-accent shrink-0">
							<Plus />
						</Button>
					)
				}
			/>
			<PopoverContent align="end" className="w-80 gap-0 p-0" onPointerDown={(e) => e.stopPropagation()}>
				<MultiSelectCommand
					groups={groups}
					getKey={(o) => o.key}
					getLabel={(o) => o.name}
					getImageKey={(o) => o.imageKey}
					value={selected}
					onValueChange={setSelected}
					placeholder={`Add to ${label}…`}
					emptyText="Nothing matches."
					className="max-h-80"
				/>
				<div className="border-border flex items-center justify-between gap-2 border-t p-2">
					<span className={cn("text-meta text-muted-foreground pl-1", selected.length === 0 && "opacity-0")}>{selected.length} selected</span>
					<Button type="button" variant="brand" size="sm" loading={pending} disabled={selected.length === 0} onClick={onAdd}>
						Add{selected.length > 0 ? ` ${selected.length}` : ""}
					</Button>
				</div>
			</PopoverContent>
		</Popover>
	);
}
