"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useCallback, useMemo, useState } from "react";

import { accentRootCss, accentStyle, getApp } from "@/lib/apps";
import { Glider, useGlide, useHoverTarget } from "@/components/glider";
import { cn } from "@/lib/utils";

import { AccountMenu } from "./account-menu";
import { AppSwitcher } from "./app-switcher";
import { HeaderSlotsContext } from "./header-slots";
import { SearchPalette } from "./search-palette";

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
	fill = false,
	desktopFillPaths,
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
	/**
	 * The content fills the screen below the header and scrolls its own panes (a
	 * trip's boards). Otherwise the page scrolls as a whole, in the window, the way
	 * a browser page does: one scrollbar, the address bar collapses on a phone, and
	 * the frosted header still blurs what scrolls under it.
	 */
	fill?: boolean;
	/**
	 * Pages that fill the screen on a desktop only, so their side-by-side panes
	 * can scroll on their own (the Inventory board's places and items). On a
	 * phone they stack and the page scrolls as a whole.
	 */
	desktopFillPaths?: readonly string[];
}) {
	const pathname = usePathname();
	const desktopFill = !fill && !!desktopFillPaths?.includes(pathname);
	const app = getApp(appId);
	const [metaEl, setMetaEl] = useState<HTMLElement | null>(null);
	const [actionsEl, setActionsEl] = useState<HTMLElement | null>(null);
	const slots = useMemo(() => ({ meta: metaEl, actions: actionsEl }), [metaEl, actionsEl]);

	return (
		<HeaderSlotsContext value={slots}>
			{app && <style>{accentRootCss(app.accent)}</style>}
			<div
				className={cn("flex w-full flex-col", fill ? "h-svh overflow-hidden" : "min-h-svh", desktopFill && "lg:h-svh lg:overflow-hidden")}
				style={app ? accentStyle(app.accent) : undefined}
			>
				<header data-tone={tone} className="app-header glass-bar sticky top-0 z-[var(--z-sticky)] shrink-0">
					<div className="flex h-13 items-center gap-2 px-4 sm:px-5">
						{app ? (
							<AppSwitcher app={app} isAdmin={isAdmin} compact={Boolean(title)} />
						) : (
							<span className="flex items-center gap-2 px-1">
								<span aria-hidden className="trove-mark" />
								<span className="text-heading [font-size:16px] font-bold">Trove</span>
							</span>
						)}
						{title}
						<div className="flex min-w-0 items-center gap-2">
							{meta && <span className="text-muted-foreground text-meta hidden truncate sm:inline">{meta}</span>}
							<span ref={setMetaEl} className="text-muted-foreground text-meta hidden min-w-0 truncate empty:hidden sm:inline" />
						</div>
						<span className="flex-1" />
						<SearchPalette />
						{trailing}
						<AccountMenu username={username} />
					</div>
					{/* On phones the actions drop to their own line under the tabs. */}
					<div className="flex flex-wrap items-end gap-x-3 px-4 sm:h-11 sm:flex-nowrap sm:px-5">
						<TabsNav label={app ? `${app.name} sections` : "Sections"}>{tabs ?? <SectionTabs sections={sections} />}</TabsNav>
						<div
							ref={setActionsEl}
							className="-mx-4 flex max-w-[calc(100%+2rem)] shrink-0 items-center gap-2 overflow-x-auto border-t border-black/[0.06] px-4 py-1.5 empty:hidden max-sm:w-[calc(100%+2rem)] sm:mx-0 sm:max-w-none sm:self-center sm:overflow-visible sm:border-0 sm:px-0 sm:pt-0 sm:pb-1"
						/>
					</div>
				</header>
				<div className={contentClassName ?? cn("app-canvas flex flex-1 p-4 sm:p-8", desktopFill && "lg:min-h-0 lg:pb-0")}>{children}</div>
			</div>
		</HeaderSlotsContext>
	);
}

/** The app's section tabs; an app that picks its tabs at runtime renders this through `tabs`. */
export function SectionTabs({ sections }: { sections: AppSection[] }) {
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

const isCurrent = (el: Element) => el.getAttribute("aria-current") === "page";
const pickCurrent = (c: HTMLElement) => c.querySelector('a[aria-current="page"]');

/**
 * The header's tab row. The current tab's accent underline glides to whichever
 * tab you open; under the pointer a soft fill and a faint bar slide from tab
 * to tab, so you can see where a click will land. Each is one persistent
 * element (see Glider), so nothing flickers as it crosses the labels.
 */
function TabsNav({ label, children }: { label: string; children: React.ReactNode }) {
	const [nav, setNav] = useState<HTMLElement | null>(null);
	const current = useGlide(nav, pickCurrent);
	const hover = useHoverTarget("a");
	const hoverFill = useGlide(nav, hover.pick);
	const pickHoverBar = useCallback(() => {
		const el = hover.pick();
		return el && !isCurrent(el) ? el : null;
	}, [hover]);
	const hoverBar = useGlide(nav, pickHoverBar);
	return (
		<nav
			ref={setNav}
			aria-label={label}
			{...hover.handlers}
			className="relative -mb-px flex min-w-0 basis-full overflow-x-auto [scrollbar-width:none] sm:flex-1 sm:basis-auto"
		>
			<Glider state={hoverFill} inset={[2, 6]} className="bg-brand/[0.07] rounded-lg" />
			<Glider state={hoverBar} shape="underline" inset={8} className="bg-brand/35 rounded-full" />
			<Glider state={current} shape="underline" inset={8} className="bg-brand rounded-full" />
			{children}
		</nav>
	);
}

/** One tab in the header's second row. */
export function HeaderTab({ href, icon, active, children }: { href: string; icon?: React.ReactNode; active: boolean; children: React.ReactNode }) {
	return (
		<Link
			href={href as Route}
			aria-current={active ? "page" : undefined}
			className={cn(
				"group relative inline-flex h-10 shrink-0 items-center gap-1.5 px-2.5 text-label whitespace-nowrap outline-none focus-visible:shadow-[inset_var(--focus-ring)] [&_svg]:size-4",
				active ? "text-brand-ink [&_svg]:text-brand font-semibold" : "text-muted-foreground hover:text-foreground [&_svg]:opacity-80",
			)}
		>
			<span className="relative inline-flex items-center gap-1.5 transition-transform duration-(--dur-fast) group-active:scale-[0.97]">
				{icon}
				{children}
			</span>
		</Link>
	);
}
