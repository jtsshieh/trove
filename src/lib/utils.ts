import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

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
