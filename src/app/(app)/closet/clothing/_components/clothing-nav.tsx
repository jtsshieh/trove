"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TITLES: Record<string, string> = {
	"/closet/clothing/brands": "Brands",
	"/closet/clothing/types": "Types",
};

/**
 * Brands and Types are where you edit the lists clothes are filed under; they're
 * reached from the clothes page's menu, so they get a way back rather than a
 * switcher that sits over the clothes themselves.
 */
export function ClothingNav() {
	const pathname = usePathname();
	const title = TITLES[pathname];
	if (!title) return null;
	return (
		<div className="mb-5 flex items-center gap-2">
			<Link
				href="/closet/clothing"
				className="text-label text-muted-foreground hover:text-foreground -ml-1 inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 outline-none focus-visible:shadow-[var(--focus-ring)]"
			>
				<ChevronLeft className="size-4" />
				Clothes
			</Link>
			<span className="text-muted-foreground/50" aria-hidden>
				/
			</span>
			<h2 className="text-heading">{title}</h2>
		</div>
	);
}
