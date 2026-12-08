import { TripMode } from "@/generated/prisma/enums";
import { differenceInCalendarDays, format, startOfToday } from "date-fns";
import { ArrowRight, Check, Map, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import React from "react";

import { buttonVariants } from "@/components/ui/button";
import { accentStyle, getApp } from "@/lib/apps";
import { cn } from "@/lib/utils";

import type { HomeSummary } from "./summary";

type NextTrip = NonNullable<HomeSummary["nextTrip"]>;

const STEPS = [
	{ mode: TripMode.Provision, label: "Provision" },
	{ mode: TripMode.Pack, label: "Pack" },
	{ mode: TripMode.Audit, label: "Audit" },
] as const;

/** Where the trip's current step is done. */
function nextStep(trip: NextTrip): { label: string; href: Route } {
	const base = `/trips/${trip.id}`;
	switch (trip.mode) {
		case TripMode.Pack:
			return { label: "Keep packing", href: `${base}/containers` as Route };
		case TripMode.Audit:
			return { label: "Audit items", href: `${base}/search` as Route };
		default:
			return { label: "Plan clothing", href: `${base}/clothing` as Route };
	}
}

/** "12 days to go", "Tomorrow", or "Day 3 of 7" once it's under way. */
function Countdown({ trip }: { trip: NextTrip }) {
	const today = startOfToday();
	const until = differenceInCalendarDays(trip.start, today);
	const length = differenceInCalendarDays(trip.end, trip.start) + 1;
	if (until <= 0) {
		const day = 1 - until;
		return <Figure value={day} unit={`of ${length}`} caption="Under way, day" captionFirst />;
	}
	if (until === 1) return <Figure value="Tomorrow" caption="Leaves" captionFirst />;
	return <Figure value={until} unit="days" caption="to go" />;
}

function Figure({ value, unit, caption, captionFirst }: { value: React.ReactNode; unit?: string; caption: string; captionFirst?: boolean }) {
	const cap = <span className="text-muted-foreground text-[13px] font-medium">{caption}</span>;
	return (
		<div className="flex flex-col">
			{captionFirst && cap}
			<div className="flex items-baseline gap-1.5">
				<span className="text-[40px] leading-none font-bold tracking-[-0.03em] tabular-nums">{value}</span>
				{unit && <span className="text-[15px] font-semibold text-foreground/70">{unit}</span>}
			</div>
			{!captionFirst && cap}
		</div>
	);
}

/**
 * The trip that's next (or under way), front and center: how long until it,
 * where it stands in Provision → Pack → Audit, how much is packed, and one
 * button for whatever comes next.
 */
export function NextTripCard({ trip }: { trip: NextTrip }) {
	const trips = getApp("trips")!;
	const step = nextStep(trip);
	const current = STEPS.findIndex((s) => s.mode === trip.mode);
	const days = differenceInCalendarDays(trip.end, trip.start) + 1;
	const pct = trip.items ? Math.round((trip.packed / trip.items) * 100) : 0;

	return (
		<section aria-labelledby="next-trip-name" style={accentStyle(trips.accent)} className="hero-wash relative overflow-hidden rounded-[22px] p-5 sm:p-7">
			<div className="relative grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
				<div className="min-w-0">
					<div className="text-brand flex items-center gap-1.5 text-[12.5px] font-semibold">
						<Map className="size-3.5" />
						Next trip
					</div>
					<h2 id="next-trip-name" className="mt-1.5 truncate text-[28px] leading-tight font-bold tracking-[-0.025em] sm:text-[34px]">
						{trip.name}
					</h2>
					<p className="text-muted-foreground mt-1 text-[14px]">
						{format(trip.start, "EEE, MMM d")} – {format(trip.end, "EEE, MMM d, y")} · {days} {days === 1 ? "day" : "days"}
					</p>

					{/* Where the trip stands: done steps ticked, the current one filled. */}
					<ol aria-label="Trip progress" className="mt-5 flex flex-wrap items-center gap-1.5">
						{STEPS.map((s, i) => {
							const done = i < current;
							const now = i === current;
							return (
								<li
									key={s.mode}
									aria-current={now ? "step" : undefined}
									className={cn(
										"inline-flex h-7 items-center gap-1.5 rounded-full pr-3 pl-1 text-[12.5px] font-semibold",
										now ? "raised-accent text-primary-foreground" : done ? "text-brand bg-white/70" : "text-muted-foreground bg-black/[0.045]",
									)}
								>
									<span
										className={cn(
											"inline-flex size-5 items-center justify-center rounded-full text-[10.5px] tabular-nums",
											now ? "bg-white/25" : done ? "bg-brand/15" : "bg-black/[0.06]",
										)}
									>
										{done ? <Check className="size-3" /> : i + 1}
									</span>
									{s.label}
								</li>
							);
						})}
					</ol>
				</div>

				<Countdown trip={trip} />
			</div>

			<div className="relative mt-6 flex flex-col gap-4 border-t border-black/[0.07] pt-5 sm:flex-row sm:items-center">
				<div className="min-w-0 flex-1">
					{trip.items > 0 ? (
						<>
							<div className="flex items-baseline justify-between gap-3 text-[13px]">
								<span className="font-semibold">
									{trip.packed} of {trip.items} packed
								</span>
								<span className="text-muted-foreground tabular-nums">{pct}%</span>
							</div>
							<div
								role="progressbar"
								aria-label="Packed"
								aria-valuenow={pct}
								aria-valuemin={0}
								aria-valuemax={100}
								className="mt-2 h-2 overflow-hidden rounded-full bg-black/[0.07]"
							>
								<div className="animate-fill bg-brand h-full rounded-full" style={{ width: `${pct}%` }} />
							</div>
						</>
					) : (
						<p className="text-muted-foreground text-[13.5px]">Nothing on the list yet. Start by choosing what to bring.</p>
					)}
				</div>
				<div className="flex shrink-0 gap-2">
					<Link href={`/trips/${trip.id}` as Route} className={buttonVariants({ variant: "outline", size: "lg" })}>
						Open trip
					</Link>
					<Link href={step.href} className={buttonVariants({ size: "lg" })}>
						{step.label}
						<ArrowRight />
					</Link>
				</div>
			</div>
		</section>
	);
}

/** No trip ahead: say so, and offer the way to plan one. */
export function NoTripCard() {
	const trips = getApp("trips")!;
	return (
		<section
			style={accentStyle(trips.accent)}
			className="hero-wash relative flex flex-col gap-4 overflow-hidden rounded-[22px] p-5 sm:flex-row sm:items-center sm:p-7"
		>
			<div className="relative min-w-0 flex-1">
				<div className="text-brand flex items-center gap-1.5 text-[12.5px] font-semibold">
					<Map className="size-3.5" />
					Trips
				</div>
				<h2 className="mt-1.5 text-[24px] leading-tight font-bold tracking-[-0.02em]">No trips coming up</h2>
				<p className="text-muted-foreground mt-1 text-[14px]">Plan one and Trove builds the packing list from what you own.</p>
			</div>
			<Link href="/trips" className={cn(buttonVariants({ size: "lg" }), "relative")}>
				<Plus />
				Plan a trip
			</Link>
		</section>
	);
}
