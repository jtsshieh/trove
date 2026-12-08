"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useMemo, useState } from "react";

import { accentStyle, getApp } from "@/lib/apps";
import { cn } from "@/lib/utils";

import { AccountMenu } from "./account-menu";
import { AppSwitcher } from "./app-switcher";
import { HeaderSlotsContext } from "./header-slots";

export interface AppSection {
	name: string;
	href: Route;
	icon: React.ReactNode;
}

/**
 * The shell every app renders: a frosted two-row header over a scrolling page.
 *
 * Row 1 is the app's name (which is also the app switcher), an optional `title`
 * after it (Trips adds "/ trip name"), a `meta` summary, then `trailing` controls
 * and the account menu. Row 2 is the app's section tabs on the left and the page's
 * actions on the right; pages fill that slot with <HeaderActions>.
 *
 * The app's accent re-themes `brand` + `primary` for the whole subtree and tints
 * the header. `tone="planner"` gives the stronger tint Trips uses, so it reads as
 * a different kind of app. `contentClassName` replaces the padded content area
 * (the trip viewer passes a full-height one that scrolls itself).
 */
export function AppShell({
	appId,
	sections = [],
	tabs,
	title,
	meta,
	trailing,
	tone = "inventory",
	username,
	isAdmin,
	children,
	contentClassName,
}: {
	appId: string;
	sections?: AppSection[];
	/** Replaces the tabs built from `sections`. */
	tabs?: React.ReactNode;
	title?: React.ReactNode;
	meta?: React.ReactNode;
	trailing?: React.ReactNode;
	tone?: "inventory" | "planner";
	username: string;
	isAdmin: boolean;
	children: React.ReactNode;
	contentClassName?: string;
}) {
	const app = getApp(appId);
	const [metaEl, setMetaEl] = useState<HTMLElement | null>(null);
	const [actionsEl, setActionsEl] = useState<HTMLElement | null>(null);
	const slots = useMemo(() => ({ meta: metaEl, actions: actionsEl }), [metaEl, actionsEl]);

	return (
		<HeaderSlotsContext value={slots}>
			<div className="flex h-svh w-full flex-col overflow-y-auto overscroll-y-none" style={app ? accentStyle(app.accent) : undefined}>
				<header data-tone={tone} className="app-header glass-bar sticky top-0 z-[var(--z-sticky)] shrink-0">
					<div className="flex h-13 items-center gap-2 px-4 sm:px-5">
						{app ? <AppSwitcher app={app} isAdmin={isAdmin} /> : <span className="px-1 text-[17px] font-bold">Trove</span>}
						{title}
						<div className="flex min-w-0 items-center gap-2">
							{meta && <span className="text-muted-foreground hidden truncate text-[13px] sm:inline">{meta}</span>}
							<span ref={setMetaEl} className="text-muted-foreground hidden min-w-0 truncate text-[13px] empty:hidden sm:inline" />
						</div>
						<span className="flex-1" />
						{trailing}
						<AccountMenu username={username} />
					</div>
					<div className="flex h-11 items-end gap-3 px-4 sm:px-5">
						<nav aria-label={app ? `${app.name} sections` : "Sections"} className="-mb-px flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
							{tabs ?? <SectionTabs sections={sections} />}
						</nav>
						<div ref={setActionsEl} className="flex shrink-0 items-center gap-2 self-center pb-1 empty:hidden" />
					</div>
				</header>
				<div className={contentClassName ?? "flex flex-1 bg-white p-4 sm:p-8"}>{children}</div>
			</div>
		</HeaderSlotsContext>
	);
}

function SectionTabs({ sections }: { sections: AppSection[] }) {
	const pathname = usePathname();
	// The longest matching href wins, so /trips/templates doesn't also light up /trips.
	const active = sections.filter((s) => pathname === s.href || pathname.startsWith(`${s.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
	return (
		<>
			{sections.map((s) => (
				<HeaderTab key={s.href} href={s.href} icon={s.icon} active={s.href === active}>
					{s.name}
				</HeaderTab>
			))}
		</>
	);
}

/** One underlined tab in the header's second row. */
export function HeaderTab({ href, icon, active, children }: { href: string; icon?: React.ReactNode; active: boolean; children: React.ReactNode }) {
	return (
		<Link
			href={href as Route}
			aria-current={active ? "page" : undefined}
			className={cn(
				"relative inline-flex h-10 shrink-0 items-center gap-1.5 px-2.5 text-[13.5px] font-medium whitespace-nowrap outline-none [&_svg]:size-4",
				"after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors",
				"focus-visible:after:bg-ring/50",
				active ? "text-foreground after:bg-brand [&_svg]:text-brand font-semibold" : "text-muted-foreground hover:text-foreground [&_svg]:opacity-80",
			)}
		>
			{icon}
			{children}
		</Link>
	);
}
