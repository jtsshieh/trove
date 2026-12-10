import { ContainerType, ProvisionSection, TripMode } from "@/generated/prisma/enums";
import { differenceInCalendarDays, eachDayOfInterval, format, isSameDay, startOfDay } from "date-fns";
import { AlertTriangle, ArrowRight, Box, CalendarX, Check, Droplets, Luggage, PackageOpen, PillBottle, Shirt, StickyNote } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import React, { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { generateClothingName } from "@/lib/generate-clothing-name";
import { imageSrc } from "@/lib/images";
import { cn } from "@/lib/utils";

import { AdvanceModeButton } from "./_components/advance-mode-button";
import { ReadyRing } from "./_components/ready-ring";
import { TripPageHeader } from "./_components/trip-page-header";
import { UnpackCard } from "./_components/unpack";
import { getCarryOnCompliance } from "./_data/compliance";
import { getTripOverview, type TripOverview } from "./_data/fetchers";
import { primaryImageKey } from "@/lib/item-images";
import { generatePackingGearName } from "@/lib/packing-gear-tile";

export default async function TripPage(props: { params: Promise<{ tripId: string }> }) {
	const { tripId } = await props.params;

	return (
		<Suspense fallback={<OverviewSkeleton />}>
			<Overview tripId={tripId} />
		</Suspense>
	);
}

async function Overview({ tripId }: { tripId: string }) {
	const [trip, compliance] = await Promise.all([getTripOverview(tripId), getCarryOnCompliance(tripId)]);
	if (!trip) return notFound();

	const facts = deriveFacts(trip, compliance?.status === "over");

	return (
		<>
			<TripPageHeader title={trip.name} />
			<div className="mx-auto flex w-full max-w-6xl flex-col gap-5 sm:gap-6">
				<UnpackCard tripId={trip.id} />
				<div className="grid gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
					<NextStep trip={trip} facts={facts} />
					<Attention facts={facts} />
				</div>
				<Boards trip={trip} facts={facts} />
				<Days trip={trip} facts={facts} />
			</div>
		</>
	);
}

/* --------------------------------------------------------------------- facts */

type Facts = ReturnType<typeof deriveFacts>;

/** Everything the dashboard says, derived once from the overview read. */
function deriveFacts(trip: TripOverview, liquidsOver: boolean) {
	const base = `/trips/${trip.id}`;
	const href = (tab: string) => `${base}${tab}` as Route;
	const days = eachDayOfInterval({ start: trip.start, end: trip.end });

	const clothes = trip.clothingProvisions;
	const essentials = trip.essentialProvisions;
	const items = [...clothes, ...essentials];
	const placed = (p: { containerProvisionId: string | null; containerless: boolean }) => p.containerProvisionId !== null || p.containerless;

	const onDay = (day: Date) => clothes.filter((p) => p.section === ProvisionSection.Day && p.day && isSameDay(p.day, day));
	const unplannedDays = days.filter((d) => onDay(d).length === 0);

	const unsorted = items.filter((p) => !placed(p));
	const looseDirect = items.filter((p) => p.containerless && p.luggageProvisionId === null);
	const containers = trip.containerProvisions;
	const itemsIn = (cp: (typeof containers)[number]) => (cp.container.type === ContainerType.Clothes ? cp.clothingProvisions : cp.essentialProvisions);
	const emptyContainers = containers.filter((cp) => itemsIn(cp).length === 0);
	const bagless = containers.filter((cp) => cp.luggageProvisionId === null);
	const unpackedItems = items.filter((p) => placed(p) && !p.packed);
	const unpackedContainers = containers.filter((cp) => !cp.packed);

	const today = startOfDay(new Date());
	const toStart = differenceInCalendarDays(trip.start, today);
	const toEnd = differenceInCalendarDays(trip.end, today);
	const length = days.length;
	const when =
		toStart > 1
			? `Starts in ${toStart} days`
			: toStart === 1
				? "Starts tomorrow"
				: toStart === 0
					? "Starts today"
					: toEnd >= 0
						? `Day ${length - toEnd} of ${length}`
						: `Ended ${format(trip.end, "MMM d")}`;

	return {
		href,
		days,
		onDay,
		unplannedDays,
		clothes,
		essentials,
		placed,
		unsorted,
		looseDirect,
		emptyContainers,
		bagless,
		unpackedItems,
		unpackedContainers,
		liquidsOver,
		when,
		today,
	};
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ----------------------------------------------------------------- next step */

const STAGE: Record<TripMode, string> = {
	[TripMode.Provision]: "Provisioning",
	[TripMode.Pack]: "Packing",
	[TripMode.Audit]: "Auditing",
};

type Step = { title: string; detail?: string } & ({ cta: string; href: Route } | { cta: string; advance: TripMode });

/** The one thing to do next, for the trip's stage. */
function nextStep(trip: TripOverview, f: Facts): Step {
	if (trip.mode === TripMode.Provision) {
		const planned = f.days.length - f.unplannedDays.length;
		if (f.unplannedDays.length > 0)
			return {
				title: planned === 0 ? "Plan what to wear each day" : `Plan what to wear for ${plural(f.unplannedDays.length, "more day")}`,
				detail: `${planned} of ${plural(f.days.length, "day")} planned`,
				cta: "Plan clothing",
				href: f.href("/clothing"),
			};
		if (f.essentials.length === 0)
			return { title: "Add your essentials", detail: "Toiletries, chargers, documents", cta: "Add essentials", href: f.href("/essentials") };
		if (trip.containerProvisions.length === 0)
			return { title: "Choose what you'll pack into", detail: "Bags, cubes, pouches", cta: "Add containers", href: f.href("/containers") };
		if (f.unsorted.length > 0)
			return { title: `Sort ${plural(f.unsorted.length, "item")} into containers`, cta: "Open containers", href: f.href("/containers") };
		if (trip.luggageProvisions.length === 0) return { title: "Add a suitcase", cta: "Open luggage", href: f.href("/luggage") };
		const loose = f.bagless.length + f.looseDirect.length;
		if (loose > 0) return { title: `Put ${plural(loose, "thing")} into a suitcase`, cta: "Open luggage", href: f.href("/luggage") };
		return { title: "Everything has a place", detail: "Time to start packing", cta: "Start packing", advance: TripMode.Pack };
	}
	if (trip.mode === TripMode.Pack) {
		if (f.unpackedItems.length > 0)
			return {
				title: `Pack ${plural(f.unpackedItems.length, "item")}`,
				detail: `${f.clothes.length + f.essentials.length - f.unpackedItems.length} packed so far`,
				cta: "Pack containers",
				href: f.href("/containers"),
			};
		if (f.unpackedContainers.length > 0)
			return { title: `Close up ${plural(f.unpackedContainers.length, "container")}`, cta: "Pack luggage", href: f.href("/luggage") };
		return { title: "All packed", detail: "Check things off as you go", cta: "Start auditing", advance: TripMode.Audit };
	}
	return { title: "Find anything you packed", detail: "Search shows which bag it's in", cta: "Search", href: f.href("/search") };
}

/** 0–1: while provisioning, how much has a day, a container and a bag; after, how much is packed. */
function readiness(trip: TripOverview, f: Facts): number {
	const items = f.clothes.length + f.essentials.length;
	if (trip.mode !== TripMode.Provision) return items === 0 ? 0 : (items - f.unpackedItems.length) / items;
	const ratios = [(f.days.length - f.unplannedDays.length) / f.days.length];
	if (items > 0) ratios.push((items - f.unsorted.length) / items);
	if (trip.containerProvisions.length > 0) ratios.push((trip.containerProvisions.length - f.bagless.length) / trip.containerProvisions.length);
	return ratios.reduce((a, b) => a + b, 0) / ratios.length;
}

function NextStep({ trip, facts }: { trip: TripOverview; facts: Facts }) {
	const step = nextStep(trip, facts);

	return (
		<section
			aria-label="Next step"
			className="hero-wash animate-rise relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-6 overflow-hidden rounded-2xl p-5 sm:p-6"
		>
			<ReadyRing
				value={readiness(trip, facts)}
				label={trip.mode === TripMode.Provision ? "planned" : "packed"}
				className="col-start-2 row-span-2 row-start-1 size-20 self-center sm:size-36"
			/>
			<div className="col-start-1 row-start-1 flex flex-col gap-1.5">
				<p className="text-eyebrow text-brand-ink">
					{STAGE[trip.mode]} · {facts.when}
				</p>
				<h2 className="text-display text-balance">{step.title}</h2>
				{step.detail && <p className="text-body text-muted-foreground">{step.detail}</p>}
			</div>
			<div className="col-start-1 row-start-2 self-end">
				{"advance" in step ? (
					<AdvanceModeButton tripId={trip.id} to={step.advance}>
						{step.cta}
					</AdvanceModeButton>
				) : (
					<Button variant="brand" nativeButton={false} render={<Link href={step.href} />}>
						{step.cta}
						<ArrowRight data-icon="inline-end" />
					</Button>
				)}
			</div>
		</section>
	);
}

/* ----------------------------------------------------------------- attention */

type AttentionRow = { icon: React.ReactNode; label: string; href: Route; urgent?: boolean };

function Attention({ facts: f }: { facts: Facts }) {
	const rows = (
		[
			f.unplannedDays.length > 0 && {
				icon: <CalendarX />,
				label: plural(f.unplannedDays.length, "day") + " with no clothes",
				href: f.href("/clothing"),
			},
			f.unsorted.length > 0 && {
				icon: <PackageOpen />,
				label: plural(f.unsorted.length, "item") + " not in a container",
				href: f.href("/containers"),
			},
			f.bagless.length > 0 && {
				icon: <Box />,
				label: plural(f.bagless.length, "container") + " not in a suitcase",
				href: f.href("/luggage"),
			},
			f.looseDirect.length > 0 && {
				icon: <Luggage />,
				label: plural(f.looseDirect.length, "loose item") + " without a suitcase",
				href: f.href("/luggage"),
			},
			f.emptyContainers.length > 0 && {
				icon: <Box />,
				label: plural(f.emptyContainers.length, "empty container"),
				href: f.href("/containers"),
			},
			f.liquidsOver && {
				icon: <Droplets />,
				label: "Carry-on liquids over the limit",
				href: f.href("/essentials"),
				urgent: true,
			},
		] as (AttentionRow | false)[]
	).filter((r): r is AttentionRow => r !== false);

	return (
		<section aria-labelledby="attention" className="card-surface animate-rise flex flex-col rounded-2xl p-2 [animation-delay:60ms]">
			<h2 id="attention" className="text-eyebrow text-muted-foreground flex items-center gap-1.5 px-3 pt-2 pb-1.5">
				Needs attention
				{rows.length > 0 && <span className="bg-brand text-brand-foreground rounded-full px-1.5 py-px tabular-nums">{rows.length}</span>}
			</h2>
			{rows.length === 0 ? (
				<div className="flex flex-1 flex-col items-center justify-center gap-2 px-3 py-6 text-center">
					<span className="bg-brand-subtle text-brand flex size-9 items-center justify-center rounded-full motion-safe:animate-[check-pop_420ms_var(--ease-out)_both]">
						<Check className="size-4.5" />
					</span>
					<p className="text-label text-muted-foreground">All clear</p>
				</div>
			) : (
				<ul className="flex flex-col">
					{rows.map((row, i) => (
						<li key={row.label} className="animate-rise" style={{ animationDelay: `${120 + i * 40}ms` }}>
							<Link
								href={row.href}
								className="group/row hover:bg-accent focus-visible:bg-accent flex items-center gap-3 rounded-xl px-3 py-2.5 outline-none transition-colors duration-(--dur-fast)"
							>
								<span
									className={cn(
										"flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4",
										row.urgent ? "bg-destructive/10 text-destructive" : "bg-brand-subtle text-brand-ink",
									)}
								>
									{row.urgent ? <AlertTriangle /> : row.icon}
								</span>
								<span className="text-body min-w-0 flex-1">{row.label}</span>
								<ArrowRight className="text-muted-foreground size-4 shrink-0 transition-transform duration-(--dur-fast) ease-(--ease-out) group-hover/row:translate-x-0.5" />
							</Link>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

/* -------------------------------------------------------------------- boards */

function Boards({ trip, facts: f }: { trip: TripOverview; facts: Facts }) {
	const packing = trip.mode !== TripMode.Provision;
	const tally = (list: { containerProvisionId: string | null; containerless: boolean; packed: boolean }[]) => ({
		total: list.length,
		placed: list.filter(f.placed).length,
		packed: list.filter((p) => p.packed).length,
	});
	const clothes = tally(f.clothes);
	const essentials = tally(f.essentials);
	const containers = {
		total: trip.containerProvisions.length,
		placed: trip.containerProvisions.filter((cp) => cp.luggageProvisionId !== null).length,
		packed: trip.containerProvisions.filter((cp) => cp.packed).length,
	};
	const bags = trip.luggageProvisions;

	const cards: { name: string; icon: React.ReactNode; href: Route; count: string; bar?: typeof clothes; caption: string; show: boolean }[] = [
		{
			name: "Clothing",
			icon: <Shirt />,
			href: f.href("/clothing"),
			count: plural(clothes.total, "piece"),
			bar: clothes,
			caption: packing ? `${clothes.packed} packed` : `${clothes.placed} in containers`,
			show: trip.mode === TripMode.Provision || clothes.total > 0,
		},
		{
			name: "Essentials",
			icon: <PillBottle />,
			href: f.href("/essentials"),
			count: plural(essentials.total, "item"),
			bar: essentials,
			caption: packing ? `${essentials.packed} packed` : `${essentials.placed} in containers`,
			show: trip.mode === TripMode.Provision || essentials.total > 0,
		},
		{
			name: "Containers",
			icon: <Box />,
			href: f.href("/containers"),
			count: plural(containers.total, "container"),
			bar: containers,
			caption: packing ? `${containers.packed} closed up` : `${containers.placed} in suitcases`,
			show: trip.mode !== TripMode.Audit,
		},
		{
			name: "Luggage",
			icon: <Luggage />,
			href: f.href("/luggage"),
			count: plural(bags.length, "bag"),
			caption: bags.length === 0 ? "None yet" : bags.map((b) => generatePackingGearName(b.luggage)).join(", "),
			show: trip.mode !== TripMode.Audit,
		},
	];

	return (
		<section aria-labelledby="boards" className="flex flex-col gap-3">
			<h2 id="boards" className="text-heading">
				{packing ? "Packed" : "Planned"}
			</h2>
			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				{cards
					.filter((c) => c.show)
					.map((card, i) => (
						<Link
							key={card.name}
							href={card.href}
							className="app-card animate-rise group/card flex min-w-0 flex-col gap-3 rounded-2xl p-4 outline-none focus-visible:shadow-[var(--shadow-card-hover),var(--focus-ring)]"
							style={{ animationDelay: `${100 + i * 50}ms` }}
						>
							<div className="flex items-center gap-2">
								<span className="app-glyph text-brand flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4">{card.icon}</span>
								<span className="text-heading min-w-0 flex-1 truncate">{card.name}</span>
								<ArrowRight className="text-muted-foreground size-4 shrink-0 opacity-0 transition-[opacity,transform] duration-(--dur-fast) ease-(--ease-out) group-hover/card:translate-x-0.5 group-hover/card:opacity-100" />
							</div>
							<div className="flex flex-col gap-1.5">
								<p className="text-title tabular-nums">{card.count}</p>
								{card.bar && <Bar {...card.bar} packing={packing} delay={200 + i * 60} />}
								<p className="text-meta text-muted-foreground truncate">{card.caption}</p>
							</div>
						</Link>
					))}
			</div>
		</section>
	);
}

/**
 * Two layers: the faint one is what has a place (in a container / suitcase), the
 * solid one what's packed. While provisioning, the placed layer is the solid one.
 */
function Bar({ total, placed, packed, packing, delay }: { total: number; placed: number; packed: number; packing: boolean; delay: number }) {
	const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);
	return (
		<div
			role="meter"
			aria-valuemin={0}
			aria-valuemax={total}
			aria-valuenow={packing ? packed : placed}
			className="recessed relative h-1.5 overflow-hidden rounded-full"
		>
			<div
				className={cn("animate-fill absolute inset-y-0 left-0 rounded-full", packing ? "bg-brand/25" : "bg-brand")}
				style={{ width: `${pct(placed)}%`, animationDelay: `${delay}ms` }}
			/>
			{packing && (
				<div
					className="bg-brand animate-fill absolute inset-y-0 left-0 rounded-full"
					style={{ width: `${pct(packed)}%`, animationDelay: `${delay + 120}ms` }}
				/>
			)}
		</div>
	);
}

/* ---------------------------------------------------------------------- days */

function Days({ trip, facts: f }: { trip: TripOverview; facts: Facts }) {
	const noteFor = (day: Date) => trip.dayNotes.find((n) => isSameDay(n.day, day))?.note;
	const everyDay = f.clothes.filter((p) => p.section === ProvisionSection.Universal).length;
	const backup = f.clothes.filter((p) => p.section === ProvisionSection.Backup).length;
	const { today } = f;

	return (
		<section aria-labelledby="days" className="flex flex-col gap-3">
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 id="days" className="text-heading">
					Day by day
				</h2>
				{(everyDay > 0 || backup > 0) && (
					<p className="text-meta text-muted-foreground">
						{[everyDay > 0 && `${everyDay} every day`, backup > 0 && `${backup} backup`].filter(Boolean).join(" · ")}
					</p>
				)}
			</div>
			<ol className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2.5">
				{f.days.map((day, i) => {
					const clothes = f.onDay(day);
					const note = noteFor(day);
					const empty = clothes.length === 0;
					const isToday = isSameDay(day, today);
					return (
						<li key={day.toISOString()} className="animate-rise min-w-0" style={{ animationDelay: `${160 + Math.min(i, 10) * 30}ms` }}>
							<Link
								href={f.href("/clothing")}
								aria-label={`${format(day, "EEEE, MMMM d")}: ${empty ? "nothing planned" : plural(clothes.length, "piece")}`}
								className={cn(
									"flex h-full min-h-32 flex-col gap-2 rounded-xl p-2.5 outline-none transition-[box-shadow,transform,background-color] duration-(--dur-fast) ease-(--ease-out) focus-visible:shadow-[var(--focus-ring)] active:scale-[0.98]",
									empty ? "border-brand/25 hover:bg-accent border border-dashed" : "app-card",
									isToday && "ring-brand ring-2",
								)}
							>
								<div className="flex items-baseline justify-between gap-1">
									<span className="text-eyebrow text-muted-foreground uppercase">{format(day, "EEE")}</span>
									<span className={cn("text-heading tabular-nums", isToday && "text-brand-ink")}>{format(day, "MMM d")}</span>
								</div>
								{empty ? (
									<span className="text-meta text-muted-foreground m-auto">Nothing yet</span>
								) : (
									<div className="flex flex-wrap gap-1">
										{clothes.slice(0, 6).map((p) => (
											<Thumb key={p.id} name={generateClothingName(p.clothing)} imageKey={primaryImageKey(p.clothing)} />
										))}
										{clothes.length > 6 && (
											<span className="text-meta bg-brand-subtle text-brand-ink flex size-8 items-center justify-center rounded-md tabular-nums">
												+{clothes.length - 6}
											</span>
										)}
									</div>
								)}
								{note && (
									<p className="text-meta text-foreground/75 mt-auto flex items-start gap-1">
										<StickyNote className="text-brand mt-0.5 size-3 shrink-0" />
										<span className="line-clamp-2">{note}</span>
									</p>
								)}
							</Link>
						</li>
					);
				})}
			</ol>
		</section>
	);
}

function Thumb({ name, imageKey }: { name: string; imageKey: string | null }) {
	return (
		<span title={name} className="bg-muted text-muted-foreground flex size-8 items-center justify-center overflow-hidden rounded-md">
			{imageKey ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img src={imageSrc(imageKey)} alt={name} loading="lazy" className="size-full object-cover" />
			) : (
				<Shirt aria-label={name} className="size-4 opacity-50" />
			)}
		</span>
	);
}

/* ----------------------------------------------------------------- skeletons */

function OverviewSkeleton() {
	return (
		<>
			<TripPageHeader title="Trip" />
			<div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
				<div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
					<Skeleton className="h-52 rounded-2xl" />
					<Skeleton className="h-52 rounded-2xl" />
				</div>
				<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
					{Array.from({ length: 4 }).map((_, i) => (
						<Skeleton key={i} className="h-36 rounded-2xl" />
					))}
				</div>
				<div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2.5">
					{Array.from({ length: 7 }).map((_, i) => (
						<Skeleton key={i} className="h-32 rounded-xl" />
					))}
				</div>
			</div>
		</>
	);
}
