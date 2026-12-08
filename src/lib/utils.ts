import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The type scale's names (text-label, text-meta …, see globals.css) are font
// sizes. Without this, tailwind-merge reads them as text colours and drops
// one whenever a real colour class follows.
const twMerge = extendTailwindMerge({
	extend: {
		classGroups: {
			"font-size": [{ text: ["display", "title", "heading", "body", "label", "meta", "eyebrow"] }],
		},
	},
});

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

/**
 * Stable callback ref that focuses an element once, when it mounts. Same
 * effect as the `autoFocus` attribute; keep it module-level so React never
 * re-invokes it on re-render.
 */
export function focusOnMount(el: HTMLElement | null) {
	el?.focus();
}
