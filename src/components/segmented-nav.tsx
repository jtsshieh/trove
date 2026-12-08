"use client";

import { motion, useReducedMotion } from "motion/react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState, type ReactNode } from "react";

import { GLIDE, INSTANT } from "@/lib/motion";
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
	const id = useId();
	const pathname = usePathname();
	const reduce = useReducedMotion();
	const spring = reduce ? INSTANT : GLIDE;
	const [hover, setHover] = useState<string | null>(null);
	const active = items.filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]?.href;

	return (
		<nav
			aria-label={label}
			onPointerLeave={() => setHover(null)}
			className={cn("recessed relative inline-flex h-8 w-fit items-center gap-0.5 rounded-(--control-radius) p-[2px]", className)}
		>
			{items.map((item) => {
				const current = item.href === active;
				return (
					<Link
						key={item.href}
						href={item.href}
						aria-current={current ? "page" : undefined}
						onPointerEnter={() => setHover(item.href)}
						className={cn(
							"group relative inline-flex h-full items-center rounded-[7px] px-2.5 text-[13px] font-medium whitespace-nowrap outline-none transition-colors duration-(--dur-fast) focus-visible:shadow-[var(--focus-ring)] [&_svg]:size-4",
							current ? "text-brand-ink [&_svg]:text-brand" : "text-muted-foreground hover:text-foreground",
						)}
					>
						{hover === item.href && !current && (
							<motion.span
								layoutId={`${id}-hover`}
								aria-hidden
								className="absolute inset-0 rounded-[7px] bg-white/55"
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								transition={{ layout: spring, opacity: { duration: 0.12 } }}
							/>
						)}
						{current && <motion.span layoutId={`${id}-pill`} aria-hidden className="pill absolute inset-0 rounded-[7px]" transition={spring} />}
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
