"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";

import { Glider, useGlide, useHoverTarget } from "@/components/glider";
import { cn } from "@/lib/utils";

export interface SegmentedNavItem {
	href: Route;
	label: string;
	icon?: ReactNode;
}

/**
 * Segmented, but for routes: a recessed track of links with the current page
 * as a raised pill that glides on the same spring as every other segmented
 * control. The longest matching href wins, so nested routes light their parent.
 */
export function SegmentedNav({ items, label, className }: { items: SegmentedNavItem[]; label: string; className?: string }) {
	const [nav, setNav] = useState<HTMLElement | null>(null);
	const pathname = usePathname();
	const pill = useGlide(
		nav,
		useCallback((c: HTMLElement) => c.querySelector('[aria-current="page"]'), []),
	);
	const hover = useHoverTarget(
		"a",
		useCallback((el: Element) => el.getAttribute("aria-current") === "page", []),
	);
	const hoverBox = useGlide(nav, hover.pick);
	const active = items.filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]?.href;

	return (
		<nav
			ref={setNav}
			aria-label={label}
			{...hover.handlers}
			className={cn("recessed relative inline-flex h-8 w-fit items-center gap-0.5 rounded-(--control-radius) p-[2px]", className)}
		>
			<Glider state={hoverBox} className="rounded-[7px] bg-white/55" />
			<Glider state={pill} className="pill rounded-[7px]" />
			{items.map((item) => {
				const current = item.href === active;
				return (
					<Link
						key={item.href}
						href={item.href}
						aria-current={current ? "page" : undefined}
						className={cn(
							"group relative inline-flex h-full items-center rounded-[7px] px-2.5 text-[13px] font-medium whitespace-nowrap outline-none focus-visible:shadow-[var(--focus-ring)] [&_svg]:size-4",
							current ? "text-brand-ink [&_svg]:text-brand" : "text-muted-foreground hover:text-foreground",
						)}
					>
						<span className="relative inline-flex items-center gap-1.5 transition-transform duration-(--dur-fast) group-active:scale-[0.96]">
							{item.icon}
							{item.label}
						</span>
					</Link>
				);
			})}
		</nav>
	);
}
