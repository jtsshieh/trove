import type { Trip } from "@/generated/prisma/client";
import { TripMode } from "@/generated/prisma/enums";
import { differenceInCalendarDays, format, isSameMonth, isSameYear, startOfDay } from "date-fns";
import { ArrowRight, Map } from "lucide-react";
import Link from "next/link";
import React from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const STAGE: Record<TripMode, string> = {
	[TripMode.Provision]: "Planning",
	[TripMode.Pack]: "Packing",
	[TripMode.Audit]: "Auditing",
};

type Timing = { group: "now" | "upcoming" | "past"; label: string; days: number };

function timing(trip: Trip, today: Date): Timing {
	const toStart = differenceInCalendarDays(new Date(trip.start), today);
	const toEnd = differenceInCalendarDays(new Date(trip.end), today);
	if (toStart > 0) return { group: "upcoming", label: toStart === 1 ? "Tomorrow" : `In ${toStart} days`, days: toStart };
	if (toEnd >= 0) return { group: "now", label: toStart === 0 ? "Starts today" : "Happening now", days: 0 };
	const ago = -toEnd;
	return { group: "past", label: ago < 30 ? `${ago} ${ago === 1 ? "day" : "days"} ago` : format(new Date(trip.end), "MMM y"), days: ago };
}

/** "Jun 30 – Jul 6, 2026", folding a shared month/year. */
function range(start: Date, end: Date): string {
	if (isSameMonth(start, end)) return `${format(start, "MMM d")} – ${format(end, "d, y")}`;
	if (isSameYear(start, end)) return `${format(start, "MMM d")} – ${format(end, "MMM d, y")}`;
	return `${format(start, "MMM d, y")} – ${format(end, "MMM d, y")}`;
}

const today = () => startOfDay(new Date());

export function TripList({ trips }: { trips: Trip[] }) {
	if (trips.length === 0) {
		return (
			<div className="card-surface animate-rise mx-auto mt-10 flex max-w-sm flex-col items-center gap-3 rounded-2xl px-6 py-10 text-center">
				<span className="app-glyph text-brand flex size-12 items-center justify-center rounded-2xl">
					<Map className="size-6" />
				</span>
				<h2 className="text-title">No trips yet</h2>
				<p className="text-body text-muted-foreground">Create one to start planning what to bring.</p>
			</div>
		);
	}

	const now = today();
	const timed = trips.map((trip) => ({ trip, t: timing(trip, now) }));
	const current = timed.filter((x) => x.t.group !== "past").sort((a, b) => a.t.days - b.t.days);
	const past = timed.filter((x) => x.t.group === "past").sort((a, b) => a.t.days - b.t.days);
	const [next, ...upcoming] = current;

	return (
		<div className="flex flex-col gap-8">
			{next && <TripCard trip={next.trip} t={next.t} featured index={0} />}
			{upcoming.length > 0 && (
				<Section title="Coming up">
					{upcoming.map(({ trip, t }, n) => (
						<TripCard key={trip.id} trip={trip} t={t} index={1 + n} />
					))}
				</Section>
			)}
			{past.length > 0 && (
				<Section title="Past trips">
					{past.map(({ trip, t }, n) => (
						<TripCard key={trip.id} trip={trip} t={t} index={current.length + n} />
					))}
				</Section>
			)}
		</div>
	);
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<section className="flex flex-col gap-3">
			<h2 className="text-heading text-muted-foreground px-1">{title}</h2>
			<div className="grid gap-3 sm:grid-cols-2">{children}</div>
		</section>
	);
}

/**
 * One trip. The whole card opens it (a stretched link); its "Open" label is the
 * link's visible text, which the e2e suite finds trips by.
 */
function TripCard({ trip, t, featured, index }: { trip: Trip; t: Timing; featured?: boolean; index: number }) {
	const start = new Date(trip.start);
	const end = new Date(trip.end);
	const length = differenceInCalendarDays(end, start) + 1;
	const past = t.group === "past";

	return (
		<div
			data-slot="card"
			className={cn(
				"group/trip animate-rise relative flex items-center gap-4 rounded-2xl transition-transform duration-(--dur-fast) ease-(--ease-out) focus-within:shadow-[var(--shadow-card-hover),var(--focus-ring)] active:scale-[0.99]",
				featured ? "hero-wash p-5 sm:p-6" : "app-card p-4",
			)}
			style={{ animationDelay: `${index * 50}ms` }}
		>
			<div
				aria-hidden
				className={cn(
					"flex shrink-0 flex-col items-center justify-center rounded-xl",
					featured
						? "raised-accent text-brand-foreground size-16 sm:size-18"
						: past
							? "bg-muted text-muted-foreground size-12"
							: "app-glyph text-brand-ink size-12",
				)}
			>
				<span className="text-eyebrow uppercase opacity-80">{format(start, "MMM")}</span>
				<span className={cn("tabular-nums", featured ? "text-title" : "text-heading")}>{format(start, "d")}</span>
			</div>
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">
				{featured && <span className="text-eyebrow text-brand-ink">{t.label}</span>}
				<h3 className={cn("truncate", featured ? "text-display" : "text-heading")}>{trip.name}</h3>
				<p className="text-meta text-muted-foreground truncate">
					{range(start, end)} · {length} {length === 1 ? "day" : "days"}
					{!past && ` · ${STAGE[trip.mode]}`}
				</p>
			</div>
			{!featured && <span className={cn("text-meta shrink-0 max-sm:hidden", past ? "text-muted-foreground" : "text-brand-ink")}>{t.label}</span>}
			<Link
				href={`/trips/${trip.id}`}
				className={cn(
					"text-label flex shrink-0 items-center gap-1 rounded-full outline-none after:absolute after:inset-0 after:rounded-2xl",
					featured ? "raised-accent text-brand-foreground p-2 sm:px-3.5" : "text-brand-ink px-1",
				)}
			>
				<span className={cn(featured ? "max-sm:sr-only" : "sr-only")}>Open</span>
				<ArrowRight className="size-4 transition-transform duration-(--dur-fast) ease-(--ease-out) group-hover/trip:translate-x-0.5" />
			</Link>
		</div>
	);
}

export function TripListLoading() {
	return (
		<div className="flex flex-col gap-8">
			<Skeleton className="h-28 w-full rounded-2xl" />
			<div className="grid gap-3 sm:grid-cols-2">
				{Array.from({ length: 4 }).map((_, i) => (
					<Skeleton key={i} className="h-20 w-full rounded-2xl" />
				))}
			</div>
		</div>
	);
}
