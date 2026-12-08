"use client";

import type { Trip } from "@/generated/prisma/client";
import { TripMode } from "@/generated/prisma/enums";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { differenceInCalendarDays, format } from "date-fns";
import { Box, Check, ChevronDown, ChevronRight, Home, Layers, Luggage, Map, PillBottle, Search, Settings, Shirt } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import { HeaderTab } from "@/components/app-shell/app-shell";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { GLIDE, INSTANT } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { changeTripMode } from "./_data/api";
import { tripsQueryOptions } from "./_data/queries";

/** The trip's tabs, and the modes each one shows in. */
const TABS = [
	{ name: "Home", icon: <Home />, href: "", mode: [TripMode.Provision, TripMode.Pack, TripMode.Audit] },
	{ name: "Clothing", icon: <Shirt />, href: "/clothing", mode: [TripMode.Provision] },
	{ name: "Essentials", icon: <PillBottle />, href: "/essentials", mode: [TripMode.Provision] },
	{ name: "Containers", icon: <Box />, href: "/containers", mode: [TripMode.Provision, TripMode.Pack] },
	{ name: "Luggage", icon: <Luggage />, href: "/luggage", mode: [TripMode.Provision, TripMode.Pack] },
	{ name: "Search", icon: <Search />, href: "/search", mode: [TripMode.Audit] },
	{ name: "Manage", icon: <Settings />, href: "/manage", mode: [TripMode.Provision, TripMode.Pack, TripMode.Audit] },
] as const;

const STEPS = [
	{ mode: TripMode.Provision, label: "Provision" },
	{ mode: TripMode.Pack, label: "Pack" },
	{ mode: TripMode.Audit, label: "Audit" },
] as const;

/** Row 2: the tabs for the trip's current mode. */
export function TripTabs({ trip }: { trip: Trip }) {
	const pathname = usePathname();
	const current = pathname.split("/")[3] ?? "";
	return (
		<>
			{TABS.filter((t) => (t.mode as readonly TripMode[]).includes(trip.mode)).map((t) => (
				<HeaderTab key={t.href} href={`/trips/${trip.id}${t.href}`} icon={t.icon} active={t.href.replace("/", "") === current}>
					{t.name}
				</HeaderTab>
			))}
		</>
	);
}

/** "/ Lisbon & Porto ⌄": the trip's name, which opens a frosted list of the other trips. */
export function TripSwitcher({ trip }: { trip: Trip }) {
	const [open, setOpen] = useState(false);
	const { data: trips } = useQuery({ ...tripsQueryOptions, enabled: open });
	const close = () => setOpen(false);
	const sorted = trips ? [...trips].sort((a, b) => +new Date(b.start) - +new Date(a.start)) : [];

	return (
		<>
			<span aria-hidden className="text-[17px] text-black/25">
				/
			</span>
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger
					render={
						<button
							type="button"
							aria-label={`${trip.name}: switch trip`}
							className={cn(
								"inline-flex h-9 min-w-0 items-center gap-1 rounded-[10px] px-1.5 outline-none hover:bg-black/[0.06] focus-visible:ring-2 focus-visible:ring-ring/50",
								open && "bg-black/[0.07]",
							)}
						/>
					}
				>
					<span className="truncate text-[18px] font-bold tracking-[-0.015em]">{trip.name}</span>
					<ChevronDown className={cn("text-muted-foreground size-3.5 shrink-0 transition-transform duration-(--dur-fast)", open && "rotate-180")} />
				</PopoverTrigger>
				<PopoverContent align="start" sideOffset={6} className="w-[300px] gap-0 p-1.5">
					<div className="flex gap-1 px-1 pt-0.5 pb-1.5">
						<SwitcherLink href="/trips" onClick={close} icon={<Map />}>
							All trips
						</SwitcherLink>
						<SwitcherLink href="/trips/templates" onClick={close} icon={<Layers />}>
							Templates
						</SwitcherLink>
					</div>
					<div className="text-muted-foreground px-2 pt-1 pb-1 text-[11.5px] font-semibold">Trips</div>
					{!trips &&
						Array.from({ length: 2 }).map((_, i) => (
							<div key={i} className="px-2 py-1.5">
								<Skeleton className="h-4 w-40" />
							</div>
						))}
					{sorted.map((t) => {
						const current = t.id === trip.id;
						return (
							<Link
								key={t.id}
								href={`/trips/${t.id}`}
								onClick={close}
								aria-current={current ? "page" : undefined}
								className={cn(
									"flex items-center gap-2 rounded-lg px-2 py-1.5 outline-none hover:bg-black/[0.05] focus-visible:bg-black/[0.05]",
									current && "bg-brand text-brand-foreground hover:bg-brand focus-visible:bg-brand",
								)}
							>
								<span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
								<span className={cn("shrink-0 text-xs", current ? "text-brand-foreground/80" : "text-muted-foreground")}>
									{format(new Date(t.start), "MMM d, y")}
								</span>
							</Link>
						);
					})}
				</PopoverContent>
			</Popover>
		</>
	);
}

function SwitcherLink({
	href,
	onClick,
	icon,
	children,
}: {
	href: "/trips" | "/trips/templates";
	onClick: () => void;
	icon: React.ReactNode;
	children: React.ReactNode;
}) {
	return (
		<Link
			href={href}
			onClick={onClick}
			className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md bg-white/70 text-xs font-medium shadow-[0_0_0_0.5px_rgb(0_0_0/0.14)] outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-3.5"
		>
			{icon}
			{children}
		</Link>
	);
}

/** "Jun 30 – Jul 6, 2026 · 7 days" */
export function TripDates({ trip }: { trip: Trip }) {
	const days = differenceInCalendarDays(trip.end, trip.start) + 1;
	return (
		<>
			{format(trip.start, "MMM d")} – {format(trip.end, "MMM d, y")} · {days} {days === 1 ? "day" : "days"}
		</>
	);
}

/**
 * Provision → Pack → Audit. The trip's mode decides which tabs show, so changing
 * it refreshes the server-rendered header.
 */
export function TripModeStepper({ trip }: { trip: Trip }) {
	const router = useRouter();
	const reduce = useReducedMotion();
	const [pending, startTransition] = useTransition();
	// Holds the chosen mode until the refreshed header commits, so the pill
	// never snaps back to the old mode between the save and the refresh.
	const [mode, setOptimistic] = useOptimistic(trip.mode);
	const currentIndex = STEPS.findIndex((s) => s.mode === mode);

	const choose = (next: TripMode) => {
		if (next === mode) return;
		startTransition(async () => {
			setOptimistic(next);
			try {
				await changeTripMode(trip.id, next);
				router.refresh();
			} catch {
				toast.error("Could not change trip mode");
			}
		});
	};

	return (
		<div role="radiogroup" aria-label="Trip mode" aria-busy={pending || undefined} className="flex shrink-0 items-center gap-0.5">
			{STEPS.map((step, i) => {
				const active = step.mode === mode;
				const done = i < currentIndex;
				return (
					<React.Fragment key={step.mode}>
						{i > 0 && <ChevronRight aria-hidden className="size-3 text-black/25 max-sm:hidden" />}
						<button
							type="button"
							role="radio"
							aria-checked={active}
							onClick={() => choose(step.mode)}
							className={cn(
								"group relative inline-flex h-7.5 items-center rounded-full pr-1 pl-1 text-[13px] font-medium transition-colors duration-[var(--dur-fast)] outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:pr-2.5",
								active ? "text-primary-foreground" : "text-muted-foreground hover:bg-black/[0.05] hover:text-foreground",
							)}
						>
							{/* The filled pill slides to the mode you pick. */}
							{active && (
								<motion.span
									layoutId="trip-mode-pill"
									aria-hidden
									className="raised-accent absolute inset-0 rounded-full"
									transition={reduce ? INSTANT : GLIDE}
								/>
							)}
							{/* Shrinks on press. Kept off the button itself, whose box the pill measures. */}
							<span className="relative inline-flex items-center gap-1.5 transition-transform duration-(--dur-fast) group-active:scale-[0.96]">
								<span
									className={cn(
										"inline-flex size-5.5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
										active ? "bg-white/25" : "bg-black/[0.06]",
									)}
								>
									{done ? <Check className="size-3" /> : i + 1}
								</span>
								<span className="hidden sm:inline">{step.label}</span>
							</span>
						</button>
					</React.Fragment>
				);
			})}
		</div>
	);
}

/** Placeholders that keep the header steady while the trip streams in. */
export function TripHeaderSkeleton({ part }: { part: "title" | "meta" | "stepper" | "tabs" }) {
	if (part === "title")
		return (
			<>
				<span aria-hidden className="text-[17px] text-black/25">
					/
				</span>
				<Skeleton className="h-5 w-36" />
			</>
		);
	if (part === "meta") return <Skeleton className="h-3.5 w-40" />;
	if (part === "stepper") return <Skeleton className="h-7.5 w-64 rounded-full" />;
	return (
		<div className="flex h-10 items-center gap-4 px-2.5">
			{Array.from({ length: 5 }).map((_, i) => (
				<Skeleton key={i} className="h-4 w-16" />
			))}
		</div>
	);
}
