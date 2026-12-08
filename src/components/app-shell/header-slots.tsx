"use client";

import React, { createContext, useContext, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

/**
 * The app header owns two slots a page can fill: `meta` (a short summary after the
 * app name on row 1) and `actions` (the page's buttons on the right of row 2).
 * Pages render <HeaderActions> / <HeaderMeta> where their data lives; the content
 * is portalled into the header, so it keeps the page's React context.
 */
export interface HeaderSlotTargets {
	meta: HTMLElement | null;
	actions: HTMLElement | null;
}

export const HeaderSlotsContext = createContext<HeaderSlotTargets>({ meta: null, actions: null });

const subscribe = () => () => {};

/**
 * Portals into the header, but only once the page has hydrated: the server
 * renders no slot content, and a slot inside a streamed Suspense boundary
 * would otherwise try to hydrate a portal the server never sent.
 */
function Slot({ target, children }: { target: keyof HeaderSlotTargets; children: React.ReactNode }) {
	const el = useContext(HeaderSlotsContext)[target];
	const hydrated = useSyncExternalStore(
		subscribe,
		() => true,
		() => false,
	);
	return hydrated && el ? createPortal(children, el) : null;
}

/** The page's buttons, shown on the right of the header's second row. */
export function HeaderActions({ children }: { children: React.ReactNode }) {
	return <Slot target="actions">{children}</Slot>;
}

/** A short summary shown after the app name, e.g. "69 pieces". */
export function HeaderMeta({ children }: { children: React.ReactNode }) {
	return <Slot target="meta">{children}</Slot>;
}

/** The page's heading for screen readers; the header already shows the app and tab. */
export function PageTitle({ children }: { children: React.ReactNode }) {
	return <h1 className="sr-only">{children}</h1>;
}
