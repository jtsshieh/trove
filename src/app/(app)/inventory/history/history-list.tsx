"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { History as HistoryIcon } from "lucide-react";
import { Suspense, useMemo, useState, useTransition } from "react";

import { variantName } from "@/app/(app)/bathroom/_components/stock-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useVolumeUnit } from "@/components/volume-unit";
import { getApp } from "@/lib/apps";
import { carriedNote, describeMovement } from "@/lib/movement-text";
import type { VolumeUnitKey } from "@/lib/units";
import { historyQueryOptions, type History, type HistoryEvent } from "@/lib/places-board";
import { HISTORY_PAGE } from "@/lib/places-board-keys";

import { sectionOf } from "../board-model";
import { entryTile } from "../entry-tile";
import { Thumb } from "../place-row";

/** Past this, the log stops growing on the page (the API's own cap). */
const MAX = 1000;

const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });
const dayYearFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });

export function HistoryContent() {
	return (
		<Suspense fallback={<HistorySkeleton />}>
			<HistoryList />
		</Suspense>
	);
}

/** "Today", "Yesterday", "Mon, Dec 7", or with the year once it's not this year. */
function dayLabel(at: Date, now: Date) {
	const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	const diff = Math.round((day(now) - day(at)) / 86_400_000);
	if (diff === 0) return "Today";
	if (diff === 1) return "Yesterday";
	return at.getFullYear() === now.getFullYear() ? dayFormat.format(at) : dayYearFormat.format(at);
}

/**
 * One log for everything, newest first: every move, check-out and check-in from
 * the board, and bathroom stock bought and used up. Grouped by day; older lines
 * load a page at a time.
 */
function HistoryList() {
	const [limit, setLimit] = useState(HISTORY_PAGE);
	const [loading, startLoading] = useTransition();
	const { data } = useSuspenseQuery(historyQueryOptions(limit));
	// "Today" is the day the page opened.
	const [now] = useState(() => new Date());

	const days = useMemo(() => {
		const out: { label: string; events: HistoryEvent[] }[] = [];
		for (const event of data.events) {
			const label = dayLabel(event.at, now);
			if (out.at(-1)?.label === label) out.at(-1)!.events.push(event);
			else out.push({ label, events: [event] });
		}
		return out;
	}, [data.events, now]);

	if (data.events.length === 0)
		return (
			<div className="animate-rise flex flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-[color-mix(in_oklch,var(--brand)_30%,transparent)] px-6 py-16 text-center">
				<span className="app-glyph text-brand mb-1 inline-flex size-12 items-center justify-center rounded-[14px] [&_svg]:size-6">
					<HistoryIcon />
				</span>
				<p className="text-heading">Nothing has changed yet</p>
				<p className="text-meta text-muted-foreground max-w-xs">Moves, check-outs and stock you buy or use up show here.</p>
			</div>
		);

	return (
		<div className="flex max-w-3xl flex-col gap-6 pb-12">
			{days.map((day) => (
				<section key={day.label} aria-label={day.label}>
					<h2 className="text-label text-muted-foreground mb-1.5 px-1">{day.label}</h2>
					<ol className="flex flex-col gap-1" data-testid="history-day">
						{day.events.map((event) => (
							<HistoryLine key={`${event.kind}:${event.id}`} event={event} items={data.items} />
						))}
					</ol>
				</section>
			))}
			{data.more && limit < MAX && (
				<Button
					type="button"
					variant="outline"
					className="self-center"
					loading={loading}
					onClick={() => startLoading(() => setLimit((n) => Math.min(MAX, n + HISTORY_PAGE)))}
				>
					Show older
				</Button>
			)}
		</div>
	);
}

// In the board's words: an opened bottle is one in use.
const UNIT_VERB = { bought: "Bought", opened: "Started using", usedUp: "Used up" } as const;

/** An item's name in a log line, from the items the log came with. */
const nameIn = (items: History["items"], id: string | null | undefined) => {
	const item = id ? items[id] : null;
	if (!item) return null;
	const tile = entryTile(item);
	return tile.label ?? tile.title;
};

/**
 * A log line's words: "Moved 2 from Home to Dorm" with its reason, or for a
 * supply "Bought 2 · Standard" from its store, "Used up 1 · 2-pack". `items` names
 * a host and what it carried; `viewer` is the item whose own history this is.
 */
export function eventText(event: HistoryEvent, unit: VolumeUnitKey, items: History["items"] = {}, viewer?: string): { what: string; note: string | null } {
	if (event.kind === "movement") {
		const m = event.movement;
		const what = describeMovement(m, { host: nameIn(items, m.hostId), item: nameIn(items, m.itemId), viewer });
		const carried = carriedNote(event.carried.map((id) => nameIn(items, id) ?? "something"));
		return { what, note: [m.reason, carried].filter(Boolean).join(" · ") || null };
	}
	const { label, volume } = variantName(event.variant, event.variant.item.bathroomProduct?.sizeUnit ?? unit);
	const size = [label, volume].filter(Boolean).join(" · ");
	// "Refilled from a refill pouch · 400 mL"
	if (event.kind === "refilled")
		return { what: `Refilled from ${event.quantity > 1 ? event.quantity : "a"} ${[label.toLowerCase(), volume].filter(Boolean).join(" · ")}`, note: null };
	// Put on a host: "Put on iPhone 16 Pro Max"; read on the host, "Screen protector put on".
	if (event.kind !== "bought" && event.onItemId) {
		const asHost = viewer === event.onItemId;
		const host = nameIn(items, event.onItemId) ?? "something no longer kept";
		const thing = nameIn(items, event.itemId) ?? "A supply";
		if (event.kind === "opened") return { what: asHost ? `${thing} put on` : `Put on ${host}`, note: size || null };
		return { what: asHost ? `${thing} used up` : `Used up on ${host}`, note: size || null };
	}
	return {
		what: `${UNIT_VERB[event.kind]} ${event.quantity} · ${size}`,
		note: event.kind === "bought" && event.retailer ? `From ${event.retailer}` : null,
	};
}

function HistoryLine({ event, items }: { event: HistoryEvent; items: History["items"] }) {
	const unit = useVolumeUnit();
	const item = items[event.itemId];
	if (!item) return null;
	const tile = entryTile(item);
	const app = getApp(sectionOf(item).appId);
	const { what, note } = eventText(event, unit, items);

	return (
		<li className="flex min-w-0 items-center gap-3 rounded-xl px-1 py-1.5" data-testid="history-line">
			<Thumb content={tile} />
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="text-label truncate font-semibold">
					{tile.title}
					{app && <span className="text-muted-foreground font-normal"> · {app.name}</span>}
				</span>
				<span className="text-meta text-muted-foreground truncate">
					<span className="text-foreground/85">{what}</span>
					{note && ` · ${note}`}
				</span>
			</span>
			<time className="text-meta text-muted-foreground shrink-0 tabular-nums" dateTime={event.at.toISOString()}>
				{timeFormat.format(event.at)}
			</time>
		</li>
	);
}

export function HistorySkeleton() {
	return (
		<div aria-hidden className="flex max-w-3xl flex-col gap-2">
			<Skeleton className="h-4 w-24" />
			{Array.from({ length: 8 }).map((_, i) => (
				<div key={i} className="flex items-center gap-3 px-1 py-1.5">
					<Skeleton className="size-10 rounded-lg" />
					<div className="flex flex-1 flex-col gap-1.5">
						<Skeleton className="h-3.5 w-40" />
						<Skeleton className="h-3 w-64 max-w-full" />
					</div>
				</div>
			))}
		</div>
	);
}
