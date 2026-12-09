"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";

import { AppChip } from "@/components/app-chip";
import { Button } from "@/components/ui/button";
import { useVolumeUnit } from "@/components/volume-unit";
import { getApp } from "@/lib/apps";

import type { OrderableItem } from "../_data/api";
import { orderableItemsQueryOptions } from "../_data/queries";
import { lineTile } from "./lines";
import { Thumb } from "./marks";

/** "closet:abc": an item's key across apps. */
export const itemKey = (i: Pick<OrderableItem, "app"> & { item: { id: string } }) => `${i.app}:${i.item.id}`;

/**
 * Choosing an item for an order line: a search over everything in the apps that
 * keep orders (Closet, Electronics, Gear, Home), each shown the way its app
 * shows it. Bathroom supplies join orders when they're bought in Inventory.
 */
export function ItemPicker({
	exclude,
	onPick,
	onCancel,
	pending,
}: {
	/** Items already on the order, by itemKey. */
	exclude?: Set<string>;
	onPick: (item: OrderableItem) => void;
	onCancel?: () => void;
	pending?: boolean;
}) {
	const unit = useVolumeUnit();
	const { data, isPending } = useQuery(orderableItemsQueryOptions);
	const [query, setQuery] = useState("");
	const items = useMemo(
		() =>
			(data ?? [])
				.filter((i) => !exclude?.has(itemKey(i)))
				.map((i) => {
					const tile = lineTile(i, unit);
					const name = tile.label ?? tile.title;
					const sub = typeof tile.subtitle === "string" ? tile.subtitle : "";
					return { i, tile, name, sub, haystack: `${name} ${sub} ${getApp(i.app)!.name}`.toLowerCase() };
				}),
		[data, exclude, unit],
	);
	const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
	const shown = items.filter((x) => words.every((w) => x.haystack.includes(w))).slice(0, 60);

	return (
		<div className="flex flex-col gap-2" data-testid="item-picker">
			<div className="flex items-center gap-2">
				<div className="relative min-w-0 flex-1">
					<Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
					<input
						type="search"
						autoFocus
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Find an item…"
						aria-label="Find an item"
						className="recessed focus-visible:recessed-focus text-body h-9 w-full rounded-(--control-radius) pr-3 pl-9 outline-none [&::-webkit-search-cancel-button]:hidden"
					/>
				</div>
				{onCancel && (
					<Button type="button" size="sm" variant="ghost" onClick={onCancel}>
						Cancel
					</Button>
				)}
			</div>
			<ul className="flex max-h-64 flex-col overflow-y-auto" aria-busy={isPending || pending}>
				{isPending && <li className="text-meta text-muted-foreground px-2 py-3">Loading items…</li>}
				{!isPending && shown.length === 0 && <li className="text-meta text-muted-foreground px-2 py-3">Nothing matches.</li>}
				{shown.map(({ i, tile, name, sub }) => {
					const app = getApp(i.app)!;
					return (
						<li key={itemKey(i)}>
							<button
								type="button"
								disabled={pending}
								onClick={() => onPick(i)}
								className="hover:bg-accent/60 flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:shadow-[var(--focus-ring)] disabled:opacity-50"
							>
								<Thumb content={tile} className="size-9 rounded-lg" />
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="text-label truncate font-medium">{name}</span>
									{sub && <span className="text-meta text-muted-foreground truncate">{sub}</span>}
								</span>
								<span className="text-meta text-muted-foreground flex shrink-0 items-center gap-1">
									<AppChip app={app} className="size-4 rounded-[5px]" />
									{app.name}
								</span>
							</button>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
