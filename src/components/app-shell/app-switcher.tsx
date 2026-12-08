"use client";

import { useQuery } from "@tanstack/react-query";
import { format, startOfToday } from "date-fns";
import { ChevronDown, Home } from "lucide-react";
import Link from "next/link";
import React, { useState } from "react";

import { tripsQueryOptions } from "@/app/(app)/trips/[tripId]/_data/queries";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { accentStyle, type AppDef, LAUNCHER_APPS } from "@/lib/apps";
import { cn } from "@/lib/utils";

/** The app's colour chip: its icon on a filled square in the app's accent. */
export function AppChip({ app, className }: { app: AppDef; className?: string }) {
	const Icon = app.icon;
	return (
		<span
			style={accentStyle(app.accent)}
			className={cn(
				"bg-brand text-brand-foreground inline-flex size-7 shrink-0 items-center justify-center rounded-[8px] shadow-[inset_0_0_0_0.5px_rgb(255_255_255/0.25),0_1px_2px_rgb(0_0_0/0.15)] [&_svg]:size-4",
				className,
			)}
		>
			<Icon />
		</span>
	);
}

const ROW = "flex items-center gap-2.5 rounded-lg px-2 py-1.5 outline-none hover:bg-black/[0.05] focus-visible:bg-black/[0.05]";

function AppRow({ app, current, onNavigate }: { app: AppDef; current: boolean; onNavigate: () => void }) {
	return (
		<Link
			href={app.href}
			onClick={onNavigate}
			aria-current={current ? "page" : undefined}
			style={accentStyle(app.accent)}
			className={cn(ROW, current && "bg-brand text-brand-foreground hover:bg-brand focus-visible:bg-brand")}
		>
			<AppChip app={app} className={cn("size-6.5", current && "shadow-[inset_0_0_0_1px_rgb(255_255_255/0.35)]")} />
			<span className="flex min-w-0 flex-col leading-tight">
				<span className="font-semibold">{app.name}</span>
				<span className={cn("truncate text-xs", current ? "text-brand-foreground/80" : "text-muted-foreground")}>{app.description}</span>
			</span>
		</Link>
	);
}

/** Up to three trips: the ones still to come or under way, soonest first, else the latest. */
function RecentTrips({ enabled, onNavigate }: { enabled: boolean; onNavigate: () => void }) {
	const { data: trips } = useQuery({ ...tripsQueryOptions, enabled });
	const [today] = useState(startOfToday);
	if (!trips?.length) return null;
	const upcoming = trips.filter((t) => new Date(t.end) >= today).sort((a, b) => +new Date(a.start) - +new Date(b.start));
	const past = trips.filter((t) => new Date(t.end) < today).sort((a, b) => +new Date(b.start) - +new Date(a.start));
	const shown = [...upcoming, ...past].slice(0, 3);

	return (
		<div className="flex flex-col">
			{shown.map((t) => (
				<Link
					key={t.id}
					href={`/trips/${t.id}`}
					onClick={onNavigate}
					className="flex h-7 items-center gap-2 rounded-md pr-2 pl-11 text-sm outline-none hover:bg-black/[0.05] focus-visible:bg-black/[0.05]"
				>
					<span className="bg-brand size-1.5 shrink-0 rounded-full" />
					<span className="truncate">{t.name}</span>
					<span className="text-muted-foreground ml-auto shrink-0 text-xs">{format(new Date(t.start), "MMM d")}</span>
				</Link>
			))}
		</div>
	);
}

/**
 * The app's name is the way out of the app: clicking "Closet ⌄" opens a frosted
 * panel headed Trove that lists every app, grouped into Inventory and Planner,
 * with the next few trips under Trips.
 */
/** `compact` hides the name on phones, to leave room for a title after it (Trips' trip). */
export function AppSwitcher({ app, isAdmin, compact = false }: { app: AppDef; isAdmin: boolean; compact?: boolean }) {
	const [open, setOpen] = useState(false);
	const close = () => setOpen(false);
	const apps = LAUNCHER_APPS.filter((a) => !a.adminOnly || isAdmin);
	const inventory = apps.filter((a) => a.group === "inventory");
	const planner = apps.filter((a) => a.group === "planner");
	const system = apps.filter((a) => a.group === "system");

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				render={
					<button
						type="button"
						aria-label={`${app.name}: switch app`}
						className={cn(
							"-ml-1.5 inline-flex h-9 shrink-0 items-center gap-2 rounded-[10px] pr-2 pl-1 outline-none hover:bg-black/[0.06] focus-visible:ring-2 focus-visible:ring-ring/50",
							open && "bg-black/[0.07] shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.08)]",
						)}
					/>
				}
			>
				<AppChip app={app} />
				<span className={cn("text-heading text-[16px]", compact ? "text-foreground/60 max-sm:sr-only" : "text-foreground")}>{app.name}</span>
				<ChevronDown className={cn("text-muted-foreground size-3.5 transition-transform duration-(--dur-fast)", open && "rotate-180")} />
			</PopoverTrigger>
			<PopoverContent align="start" sideOffset={6} className="w-[340px] gap-0 p-1.5">
				<div className="flex items-center gap-2 px-2 pt-1.5 pb-1">
					<span className="bg-foreground text-background inline-flex size-5.5 items-center justify-center rounded-md text-[11px] font-bold">T</span>
					<span className="font-bold">Trove</span>
					<Link
						href="/"
						onClick={close}
						className="text-muted-foreground ml-auto inline-flex h-6.5 items-center gap-1.5 rounded-md bg-white/70 px-2 text-xs shadow-[0_0_0_0.5px_rgb(0_0_0/0.14)] hover:text-foreground"
					>
						<Home className="size-3.5" /> All apps
					</Link>
				</div>
				<GroupLabel>Inventory</GroupLabel>
				{inventory.map((a) => (
					<AppRow key={a.id} app={a} current={a.id === app.id} onNavigate={close} />
				))}
				<GroupLabel>Planner</GroupLabel>
				{planner.map((a) => (
					<React.Fragment key={a.id}>
						<AppRow app={a} current={a.id === app.id} onNavigate={close} />
						<div style={accentStyle(a.accent)}>
							<RecentTrips enabled={open} onNavigate={close} />
						</div>
					</React.Fragment>
				))}
				{system.length > 0 && (
					<>
						<hr className="mx-1 my-1.5 border-black/10" />
						{system.map((a) => (
							<AppRow key={a.id} app={a} current={a.id === app.id} onNavigate={close} />
						))}
					</>
				)}
			</PopoverContent>
		</Popover>
	);
}

function GroupLabel({ children }: { children: React.ReactNode }) {
	return <div className="text-muted-foreground px-2 pt-2.5 pb-1 text-[11.5px] font-semibold">{children}</div>;
}
