"use client";

import type { Route } from "next";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { createContext, use, useMemo, useState } from "react";

import { accentRootCss, accentStyle, getApp } from "@/lib/apps";
import { GLIDE, INSTANT } from "@/lib/motion";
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
			{app && <style>{accentRootCss(app.accent)}</style>}
			<div className="flex h-svh w-full flex-col overflow-y-auto overscroll-y-none" style={app ? accentStyle(app.accent) : undefined}>
				<header data-tone={tone} className="app-header glass-bar sticky top-0 z-[var(--z-sticky)] shrink-0">
					<div className="flex h-13 items-center gap-2 px-4 sm:px-5">
						{app ? <AppSwitcher app={app} isAdmin={isAdmin} compact={Boolean(title)} /> : <span className="px-1 text-[17px] font-bold">Trove</span>}
						{title}
						<div className="flex min-w-0 items-center gap-2">
							{meta && <span className="text-muted-foreground hidden truncate text-[13px] sm:inline">{meta}</span>}
							<span ref={setMetaEl} className="text-muted-foreground hidden min-w-0 truncate text-[13px] empty:hidden sm:inline" />
						</div>
						<span className="flex-1" />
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

/** Which tab the pointer is over, shared so one hover highlight can travel between tabs. */
const TabHoverContext = createContext<{ hovered: string | null; setHovered: (href: string | null) => void }>({
	hovered: null,
	setHovered: () => {},
});

function TabsNav({ label, children }: { label: string; children: React.ReactNode }) {
	const [hovered, setHovered] = useState<string | null>(null);
	const value = useMemo(() => ({ hovered, setHovered }), [hovered]);
	return (
		<nav
			aria-label={label}
			onPointerLeave={() => setHovered(null)}
			className="-mb-px flex min-w-0 basis-full overflow-x-auto [scrollbar-width:none] sm:flex-1 sm:basis-auto"
		>
			<TabHoverContext value={value}>{children}</TabHoverContext>
		</nav>
	);
}

/**
 * One tab in the header's second row. The active tab carries the accent
 * underline, which glides to whichever tab you open; under the pointer a soft
 * highlight and a faint bar slide from tab to tab, so you can see where a
 * click will land before you make it.
 */
export function HeaderTab({ href, icon, active, children }: { href: string; icon?: React.ReactNode; active: boolean; children: React.ReactNode }) {
	const reduce = useReducedMotion();
	const spring = reduce ? INSTANT : GLIDE;
	const { hovered, setHovered } = use(TabHoverContext);
	const isHovered = hovered === href;
	return (
		<Link
			href={href as Route}
			aria-current={active ? "page" : undefined}
			onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(href)}
			onFocus={() => setHovered(href)}
			onBlur={() => setHovered(null)}
			className={cn(
				"relative inline-flex h-10 shrink-0 items-center gap-1.5 px-2.5 text-[13.5px] font-medium whitespace-nowrap outline-none transition-colors duration-(--dur-fast) [&_svg]:relative [&_svg]:size-4",
				active ? "text-foreground [&_svg]:text-brand font-semibold" : "text-muted-foreground [&_svg]:opacity-80",
				isHovered && "text-foreground",
			)}
		>
			{isHovered && (
				<motion.span
					layoutId="header-tab-hover"
					aria-hidden
					className="absolute inset-x-0.5 inset-y-1.5 rounded-lg bg-black/[0.055]"
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					transition={{ layout: spring, opacity: { duration: 0.12 } }}
				/>
			)}
			{isHovered && !active && (
				<motion.span
					layoutId="header-tab-hover-bar"
					aria-hidden
					className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-black/20"
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					transition={{ layout: spring, opacity: { duration: 0.12 } }}
				/>
			)}
			<span className="relative inline-flex items-center gap-1.5">
				{icon}
				{children}
			</span>
			{/* One underline for the whole row: it glides to the tab you open. */}
			{active && (
				<motion.span layoutId="header-tab-underline" aria-hidden className="bg-brand absolute inset-x-2 bottom-0 h-0.5 rounded-full" transition={spring} />
			)}
		</Link>
	);
}
