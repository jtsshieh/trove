"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};

/**
 * Renders its children only once the page has hydrated. Header slots portal into
 * the header, which exists on the client during hydration but not on the server,
 * so a slot filled inside a streamed boundary would otherwise mismatch.
 */
export function AfterHydration({ children }: { children: ReactNode }) {
	const hydrated = useSyncExternalStore(
		subscribe,
		() => true,
		() => false,
	);
	return hydrated ? children : null;
}
