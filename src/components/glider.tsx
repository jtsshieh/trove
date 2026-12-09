"use client";

import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";

import { GLIDE } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Sliding highlights without flicker.
 *
 * Every sliding pill, underline and hover highlight in the app is ONE element
 * per group that stays mounted and moves (by transform) to its target. It
 * never unmounts and re-fades per item, which is what made highlights flicker
 * as they crossed text. When a highlight appears from nothing (pointer enters
 * the group) it shows up in place and only fades in; it slides only between
 * targets. Text colors flip instantly rather than transitioning under it.
 */

export interface GlideBox {
	x: number;
	y: number;
	w: number;
	h: number;
}

interface GlideState {
	box: GlideBox | null;
	/** True for the update where the highlight went from hidden to shown. */
	appearing: boolean;
}

/** Attributes the selection/highlight of our controls is reflected in. */
const WATCHED = ["aria-checked", "aria-current", "aria-selected", "data-active", "data-selected", "data-highlighted"];

/**
 * Where `el` sits in `container`'s content, from layout offsets rather than the
 * screen: a popup still scaling open (or any transform) doesn't skew it, and
 * scrolling doesn't move it. Falls back to the screen rects when `container`
 * isn't on `el`'s offset-parent chain.
 */
function measure(container: HTMLElement, el: HTMLElement): GlideBox {
	let x = 0;
	let y = 0;
	let node: Element | null = el;
	while (node instanceof HTMLElement && node !== container) {
		x += node.offsetLeft;
		y += node.offsetTop;
		node = node.offsetParent;
	}
	if (node === container) return { x, y, w: el.offsetWidth, h: el.offsetHeight };
	const c = container.getBoundingClientRect();
	const r = el.getBoundingClientRect();
	return { x: r.left - c.left + container.scrollLeft, y: r.top - c.top + container.scrollTop, w: r.width, h: r.height };
}

/**
 * The box (relative to `container`, scroll included) of whichever element
 * `pick` returns. Pass the container element itself (keep it in state via a
 * callback ref), so a container that mounts later, like a popup, still wires up. Re-measures when a watched attribute changes anywhere inside
 * the container, when it resizes, and when `pick` changes.
 */
export function useGlide(container: HTMLElement | null, pick: (container: HTMLElement) => Element | null): GlideState {
	const [state, setState] = useState<GlideState>({ box: null, appearing: false });

	const update = useCallback(() => {
		const c = container;
		if (!c) return;
		const el = pick(c);
		const box = el instanceof HTMLElement ? measure(c, el) : null;
		// Runs from a layout effect on purpose: the box comes from the rendered DOM,
		// and setting it before paint keeps the highlight from lagging a frame.
		// oxlint-disable-next-line react/set-state-in-effect
		setState((prev) => {
			if (!box) return prev.box ? { box: null, appearing: false } : prev;
			const p = prev.box;
			if (p && p.x === box.x && p.y === box.y && p.w === box.w && p.h === box.h) return prev;
			return { box, appearing: !p };
		});
	}, [container, pick]);

	useLayoutEffect(update, [update]);

	useEffect(() => {
		const c = container;
		if (!c) return;
		const mo = new MutationObserver(update);
		mo.observe(c, { subtree: true, childList: true, attributes: true, attributeFilter: WATCHED });
		const ro = new ResizeObserver(update);
		ro.observe(c);
		return () => {
			mo.disconnect();
			ro.disconnect();
		};
	}, [container, update]);

	return state;
}

/**
 * Tracks which item the pointer is over, for a hover highlight. Items are the
 * container's descendants matching `itemSelector`; `exclude` drops one (e.g. the
 * selected item, which has its own pill).
 */
export function useHoverTarget(itemSelector: string, exclude?: (el: Element) => boolean) {
	const [hovered, setHovered] = useState<Element | null>(null);
	const onPointerOver = useCallback(
		(e: React.PointerEvent) => {
			if (e.pointerType !== "mouse") return;
			const item = (e.target as Element).closest(itemSelector);
			// Gaps between items keep the last target, so crossing one doesn't blink.
			if (!item) return;
			setHovered(exclude?.(item) ? null : item);
		},
		[itemSelector, exclude],
	);
	const onPointerLeave = useCallback(() => setHovered(null), []);
	const pick = useCallback(() => (hovered?.isConnected && !exclude?.(hovered) ? hovered : null), [hovered, exclude]);
	return { pick, handlers: { onPointerOver, onPointerLeave } };
}

/**
 * The highlight itself. `shape="fill"` covers the target's box (optionally
 * inset); `shape="underline"` is a 2px bar along its bottom edge.
 */
export function Glider({
	state,
	className,
	shape = "fill",
	inset = 0,
}: {
	state: GlideState;
	className?: string;
	shape?: "fill" | "underline";
	/** Px to pull in from the target's edges: one number, or [x, y]. */
	inset?: number | [number, number];
}) {
	const reduce = useReducedMotion();
	const { box, appearing } = state;
	const [ix, iy] = typeof inset === "number" ? [inset, inset] : inset;
	const move = reduce || appearing ? { duration: 0 } : GLIDE;
	const target = box
		? shape === "underline"
			? { x: box.x + ix, y: box.y + box.h - 2, width: Math.max(0, box.w - ix * 2), height: 2, opacity: 1 }
			: { x: box.x + ix, y: box.y + iy, width: Math.max(0, box.w - ix * 2), height: Math.max(0, box.h - iy * 2), opacity: 1 }
		: { opacity: 0 };
	return (
		<motion.span
			aria-hidden
			initial={false}
			animate={target}
			transition={{ x: move, y: move, width: move, height: move, opacity: { duration: reduce ? 0 : 0.14 } }}
			style={{ opacity: 0 }}
			className={cn("pointer-events-none absolute top-0 left-0 will-change-transform", className)}
		/>
	);
}
