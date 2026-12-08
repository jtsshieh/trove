"use client";

import { AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { TroveScene, useSceneContinues, type SceneHandle } from "./trove-scene";

/** How long the packing-up plays before the app takes over. */
const FINISH_MS = 1320;

/**
 * Ends a sign-in: flips the frame into its signed-in animation, then moves to
 * the app. The home page is prefetched up front so the hand-off is instant.
 */
export function useFinishSignIn() {
	const router = useRouter();
	const [done, setDone] = useState(false);
	useEffect(() => router.prefetch("/"), [router]);
	const finish = useCallback(() => {
		setDone(true);
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		window.setTimeout(() => router.push("/"), reduce ? 0 : FINISH_MS);
	}, [router]);
	return { done, finish };
}

/**
 * The frame for screens outside the app shell (sign-in, first-run setup). On a
 * wide screen it splits: the trove scene on one side, the form on the other;
 * on a phone the scene is a band above the form. `step` keys the form so each
 * step rises in; `gathered` draws the scene's things in over the case (you've
 * said who you are); bump `shake` on a wrong answer; `done` packs the case and
 * blooms into the app. Typing in the form makes the things hop.
 */
export function AuthFrame({
	title,
	description,
	children,
	step,
	wide,
	gathered,
	shake = 0,
	done,
}: {
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
	step?: string;
	wide?: boolean;
	gathered?: boolean;
	shake?: number;
	done?: boolean;
}) {
	const form = useRef<HTMLDivElement>(null);
	const scene = useRef<SceneHandle>(null);
	const continued = useSceneContinues();
	useEffect(() => {
		if (!shake || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		scene.current?.flinch();
		form.current?.animate([{ translate: "0" }, { translate: "-7px" }, { translate: "6px" }, { translate: "-4px" }, { translate: "2px" }, { translate: "0" }], {
			duration: 380,
			easing: "ease-out",
		});
	}, [shake]);

	return (
		<div
			data-done={done || undefined}
			data-continued={continued || undefined}
			className="home-backdrop relative grid min-h-svh w-full grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-1"
		>
			<TroveScene
				ref={scene}
				continued={continued}
				stage={done ? "pack" : gathered ? "gather" : "scatter"}
				className="m-2.5 h-[clamp(200px,32svh,270px)] lg:m-3 lg:h-auto"
			/>
			<div className="flex flex-col items-center px-5 pt-7 pb-12 sm:pt-12 lg:justify-center lg:px-12 lg:py-12">
				<div ref={form} onInput={() => scene.current?.nudge()} className={cn("auth-form flex w-full flex-col gap-8", wide ? "max-w-md" : "max-w-sm")}>
					<div className="flex items-center gap-2">
						<span aria-hidden className="trove-mark auth-mark block" />
						<span className="text-heading auth-word">Trove</span>
					</div>
					<div key={step} className="animate-rise flex flex-col gap-6">
						<div className="flex flex-col gap-1.5">
							<h1 className="text-display">{title}</h1>
							{description && <p className="text-body text-muted-foreground">{description}</p>}
						</div>
						{children}
					</div>
				</div>
			</div>
			<span aria-hidden className="auth-veil home-backdrop" />
		</div>
	);
}

/** An inline error line for a sign-in step. */
export function AuthError({ children }: { children: ReactNode }) {
	return (
		<div role="alert" className="text-destructive bg-destructive/[0.07] text-label animate-rise flex items-start gap-2 rounded-[10px] px-3 py-2.5">
			<AlertCircle className="mt-px size-4 shrink-0" />
			<span>{children}</span>
		</div>
	);
}

/** "Signing in as …": the username carried from step one. */
export function AuthUser({ username }: { username: string }) {
	return (
		<div className="recessed flex items-center gap-2.5 self-start rounded-full py-1 pr-3.5 pl-1">
			<span aria-hidden className="bg-foreground/80 text-background text-eyebrow inline-flex size-6 items-center justify-center rounded-full uppercase">
				{username.slice(0, 1)}
			</span>
			<span className="text-label">{username}</span>
		</div>
	);
}
