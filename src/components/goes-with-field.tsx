"use client";

import { useQuery } from "@tanstack/react-query";
import { Paperclip, Plus, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ItemPickerDialog, pickOptions } from "@/components/item-picker";
import { Thumb } from "@/app/(app)/inventory/place-row";
import { appItemHref } from "@/lib/item-href";
import { isKept, linkName, linksQueryOptions, recordOf, setMates, useJoinSet, useLeaveSet, type LinkItem } from "@/lib/links";
import { cn } from "@/lib/utils";

/**
 * What an item goes with, in any app: a toothbrush, its case and its charger. A
 * set says they belong together; each keeps its own place (the Board shows when
 * one is apart). Things that can't be apart, a phone's case, are attached on the
 * Board instead, and this says so.
 *
 * `recordId` is the item's record in its own app; the field finds its item.
 */
export function GoesWithField({ recordId, className }: { recordId: string; className?: string }) {
	const { data: links } = useQuery(linksQueryOptions);
	const [picking, setPicking] = useState(false);
	const join = useJoinSet();
	const leave = useLeaveSet();
	const items = links?.items ?? [];
	const item = items.find((i) => recordOf(i)?.id === recordId);
	if (!links || !item) return null;

	const mates = setMates(items, item);
	const host = item.attachedToId ? items.find((i) => i.id === item.attachedToId) : null;
	const attached = items.filter((i) => i.attachedToId === item.id);
	const taken = new Set([item.id, ...mates.map((m) => m.id)]);
	const options = pickOptions(items.filter((i) => !taken.has(i.id) && isKept(i)));

	return (
		<section aria-label="Goes with" className={cn("flex min-w-0 flex-col gap-1.5", className)} data-testid="goes-with">
			<div className="flex items-center gap-2">
				<span className="text-label font-medium">Goes with</span>
				<button
					type="button"
					onClick={() => setPicking(true)}
					className="text-meta text-brand-ink ml-auto inline-flex items-center gap-0.5 rounded-md outline-none hover:underline focus-visible:shadow-[var(--focus-ring)]"
				>
					<Plus className="size-3.5" /> Add
				</button>
			</div>
			{mates.length === 0 ? (
				<p className="text-meta text-muted-foreground">Nothing yet. Add what belongs with it, from any app; each keeps its own place.</p>
			) : (
				<ul className="flex flex-wrap gap-1.5">
					{mates.map((mate) => (
						<MateChip key={mate.id} mate={mate} onRemove={() => leave.mutate(mate.id)} pending={leave.isPending} />
					))}
				</ul>
			)}
			{(host || attached.length > 0) && (
				<p className="text-meta text-muted-foreground inline-flex items-center gap-1">
					<Paperclip aria-hidden className="size-3" />
					{host ? `Attached to ${linkName(host).title}` : `With ${attached.map((a) => linkName(a).title).join(", ")} attached`}. Change it on the Board.
				</p>
			)}
			<ItemPickerDialog
				open={picking}
				onOpenChange={setPicking}
				title={`What goes with ${linkName(item).title}?`}
				description="They belong together but can be apart, like a toothbrush and its charger. Something that's on it, like a phone's case, is attached on the Board instead."
				options={options}
				placeholder="Search every app…"
				onPick={(id) => join.mutate({ itemId: item.id, withItemId: id }, { onSuccess: () => setPicking(false) })}
			/>
		</section>
	);
}

/** A set-mate: its picture and name, linking to it in its app, and a way out of the set. */
function MateChip({ mate, onRemove, pending }: { mate: LinkItem; onRemove: () => void; pending: boolean }) {
	const { title, tile } = linkName(mate);
	const target = appItemHref(mate);
	return (
		<li className="bg-brand/8 flex h-8 min-w-0 items-center gap-1.5 rounded-full pr-1 pl-1" data-testid="goes-with-item">
			<span className="size-6 shrink-0 overflow-hidden rounded-full">
				<Thumb content={tile} className="origin-top-left scale-60" />
			</span>
			{target ? (
				<Link
					href={target.href}
					className="text-meta max-w-48 truncate rounded-sm font-medium outline-none hover:underline focus-visible:shadow-[var(--focus-ring)]"
				>
					{title}
				</Link>
			) : (
				<span className="text-meta max-w-48 truncate font-medium">{title}</span>
			)}
			<button
				type="button"
				onClick={onRemove}
				disabled={pending}
				aria-label={`${title} doesn't go with it`}
				className="text-muted-foreground hover:text-foreground grid size-6 place-items-center rounded-full outline-none hover:bg-black/5 focus-visible:shadow-[var(--focus-ring)]"
			>
				<X className="size-3.5" />
			</button>
		</li>
	);
}
