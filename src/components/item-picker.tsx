"use client";

import type { ReactNode } from "react";

import { Thumb } from "@/app/(app)/inventory/place-row";
import { DOMAIN_GROUPS, entryTile } from "@/app/(app)/inventory/entry-tile";
import type { TileContent } from "@/components/tile";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { LinkItem } from "@/lib/links";

/** One thing to pick: its name, a line that tells it apart, and the app it's from. */
export interface PickOption {
	id: string;
	label: string;
	detail: string | null;
	group: string;
	tile: TileContent;
}

/** Items as picker options, by app in the launcher's order. */
export function pickOptions(items: readonly LinkItem[], detail?: (item: LinkItem) => string | null): PickOption[] {
	const order = (group: string) => DOMAIN_GROUPS.findIndex((g) => g.label === group);
	return items
		.map((item) => {
			const tile = entryTile(item);
			const group = item.nature === "Durable" ? (DOMAIN_GROUPS.find((g) => g.domains.includes(item.domain))?.label ?? "Other") : "Supplies";
			const subtitle = typeof tile.subtitle === "string" ? tile.subtitle : null;
			return { id: item.id, label: tile.label ?? tile.title, detail: detail?.(item) ?? subtitle, group, tile };
		})
		.sort((a, b) => order(a.group) - order(b.group) || a.label.localeCompare(b.label));
}

/**
 * A searchable list of items across every app, grouped by app: type to narrow,
 * arrows and Enter to pick. Every item's name is its search text.
 */
export function ItemPickerList({
	options,
	onPick,
	placeholder = "Search everything…",
	empty = "Nothing matches.",
}: {
	options: PickOption[];
	onPick: (id: string) => void;
	placeholder?: string;
	empty?: ReactNode;
}) {
	const groups = [...new Set(options.map((o) => o.group))];
	return (
		<Command className="recessed rounded-xl" data-testid="item-picker">
			<CommandInput placeholder={placeholder} aria-label={placeholder} />
			<CommandList className="max-h-72">
				<CommandEmpty>{empty}</CommandEmpty>
				{groups.map((group) => (
					<CommandGroup key={group} heading={group}>
						{options
							.filter((o) => o.group === group)
							.map((o) => (
								<CommandItem key={o.id} value={`${o.label} ${o.id}`} keywords={[o.detail ?? "", group]} onSelect={() => onPick(o.id)}>
									<Thumb content={o.tile} className="scale-90" />
									<span className="flex min-w-0 flex-col">
										<span className="text-label truncate">{o.label}</span>
										{o.detail && <span className="text-meta text-muted-foreground truncate">{o.detail}</span>}
									</span>
								</CommandItem>
							))}
					</CommandGroup>
				))}
			</CommandList>
		</Command>
	);
}

/** The picker in a dialog of its own: "Attach to…", "Put one on…". */
export function ItemPickerDialog({
	open,
	onOpenChange,
	title,
	description,
	options,
	onPick,
	placeholder,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: string;
	options: PickOption[];
	onPick: (id: string) => void;
	placeholder?: string;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					{description && <DialogDescription>{description}</DialogDescription>}
				</DialogHeader>
				<ItemPickerList options={options} onPick={onPick} placeholder={placeholder} />
			</DialogContent>
		</Dialog>
	);
}
