"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import type { AppForm } from "@/components/ui/form";
import type { CaptureApp } from "@/lib/receipt";

/**
 * Handing a photo's reading to the app that keeps the thing: the capture is
 * parked in the tab's session storage and the app opens with `?capture`; its add
 * dialog picks it up, opens itself and fills in what was read.
 */

export interface Capture {
	app: CaptureApp;
	/** The photo, kept as the item's first; null when it isn't kept (a document). */
	imageKey: string | null;
	/** Field values for the add dialog's form, by field name. */
	fields: Record<string, unknown>;
}

const KEY = "trove:capture";
export const CAPTURE_PARAM = "capture";

/** Where each app's add dialog lives. */
export const CAPTURE_HREF: Record<CaptureApp, Route> = {
	closet: "/closet/clothing",
	electronics: "/electronics",
	bathroom: "/bathroom",
	gear: "/gear",
	home: "/home",
	luggage: "/gear/luggage" as Route,
	containers: "/gear/containers" as Route,
	documents: "/documents",
};

export function handOff(router: ReturnType<typeof useRouter>, capture: Capture) {
	sessionStorage.setItem(KEY, JSON.stringify(capture));
	router.push(`${CAPTURE_HREF[capture.app]}?${CAPTURE_PARAM}=1` as Route);
}

/** Takes a capture meant for this app, once: the first add dialog to ask gets it. */
function claim(app: CaptureApp): Capture | null {
	const raw = sessionStorage.getItem(KEY);
	if (!raw) return null;
	try {
		const capture = JSON.parse(raw) as Capture;
		if (capture.app !== app) return null;
		sessionStorage.removeItem(KEY);
		return capture;
	} catch {
		sessionStorage.removeItem(KEY);
		return null;
	}
}

/** In an add dialog: when the app opens with a capture for it, `apply` it. */
export function useCapture(app: CaptureApp, apply: (capture: Capture) => void) {
	const params = useSearchParams();
	const router = useRouter();
	const pathname = usePathname();
	const latest = useRef(apply);
	useEffect(() => {
		latest.current = apply;
	});
	const wanted = params.has(CAPTURE_PARAM);

	useEffect(() => {
		if (!wanted) return;
		const capture = claim(app);
		if (!capture) return;
		latest.current(capture);
		const rest = new URLSearchParams(params);
		rest.delete(CAPTURE_PARAM);
		router.replace(`${pathname}${rest.size ? `?${rest}` : ""}` as Route, { scroll: false });
	}, [wanted, app, params, pathname, router]);
}

/**
 * Fills an add dialog's form from a capture: the photo first, then each read
 * field. Values it can't take are left for the form to flag; ones it has no field for, its schema drops.
 */
export function fillFromCapture(form: AppForm<any>, capture: Capture) {
	const values = form.getValues() as Record<string, unknown>;
	if (capture.imageKey && "images" in values) form.setValue("images" as never, [{ key: capture.imageKey, label: null }] as never);
	for (const [name, value] of Object.entries(capture.fields)) {
		if (name === "images" || name === "orders") continue;
		if (value === undefined || value === null || value === "") continue;
		form.setValue(name as never, value as never);
	}
}
