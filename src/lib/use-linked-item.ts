"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/** The search param another app links to one item with: `/closet/clothing?item=<id>`. */
export const LINKED_ITEM_PARAM = "item";

/** A list page's address that opens one item: its edit dialog, with the card scrolled to. */
export const linkedItemHref = (href: string, id: string) => `${href}?${new URLSearchParams({ [LINKED_ITEM_PARAM]: id })}` as Route;

/**
 * Opens the item a link points at (`?item=<id>`, from Orders): its editor opens,
 * its card (marked `data-item-id`) scrolls into view and rings for a moment, and
 * the param is cleared so a reload or Back doesn't open it again. An item the
 * list hides (archived, filtered out) still opens; there's just no card to show.
 */
export function useLinkedItem<T extends { id: string }>(items: readonly T[], open: (item: T) => void) {
	const params = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();
	const id = params.get(LINKED_ITEM_PARAM);
	const handled = useRef<string | null>(null);

	useEffect(() => {
		if (!id || handled.current === id) return;
		const item = items.find((i) => i.id === id);
		if (!item) return;
		handled.current = id;
		open(item);

		const rest = new URLSearchParams(params);
		rest.delete(LINKED_ITEM_PARAM);
		router.replace(`${pathname}${rest.size ? `?${rest}` : ""}` as Route, { scroll: false });

		// After the dialog mounts, so the card sits where it will be when the dialog closes.
		requestAnimationFrame(() => ringCard(id));
	}, [id, items, open, params, pathname, router]);
}

/** Scrolls the card marked `data-item-id={id}` into view and rings it for a moment. */
export function ringCard(id: string) {
	const card = document.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`);
	if (!card) return false;
	const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
	card.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
	if (still) return true;
	card.animate(
		[
			// An outline, so the card's own shadow stays as it is.
			{ outline: "3px solid transparent", outlineOffset: "3px" },
			{ outline: "3px solid var(--brand)", outlineOffset: "3px", offset: 0.15 },
			{ outline: "3px solid var(--brand)", outlineOffset: "3px", offset: 0.7 },
			{ outline: "3px solid transparent", outlineOffset: "3px" },
		],
		{ duration: 2200, easing: "ease-out" },
	);
	return true;
}
