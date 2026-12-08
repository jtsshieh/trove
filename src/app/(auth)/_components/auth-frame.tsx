"use client";

import { AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** How long the signed-in bloom plays before the app takes over. */
const FINISH_MS = 700;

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
 * The frame for screens outside the app shell (sign-in, first-run setup): the
 * home page's soft backdrop with drifting orbs, the Trove mark, and a frosted
 * card. `step` keys the card's content so each step rises in; bump `shake` to
 * shake the card on a wrong answer; `done` plays the signed-in bloom.
 */
export function AuthFrame({
	title,
	description,
	children,
	step,
	wide,
	shake = 0,
	done,
}: {
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
	step?: string;
	wide?: boolean;
	shake?: number;
	done?: boolean;
}) {
	const card = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!shake || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		card.current?.animate([{ translate: "0" }, { translate: "-7px" }, { translate: "6px" }, { translate: "-4px" }, { translate: "2px" }, { translate: "0" }], {
			duration: 380,
			easing: "ease-out",
		});
	}, [shake]);

	return (
		<div data-done={done || undefined} className="home-backdrop relative flex min-h-svh w-full flex-col items-center justify-center overflow-hidden px-4 py-10">
			<span aria-hidden className="auth-orb auth-orb-a" />
			<span aria-hidden className="auth-orb auth-orb-b" />
			<div className={cn("relative flex w-full flex-col items-center gap-6", wide ? "max-w-lg" : "max-w-sm")}>
				<div className="flex items-center gap-2">
					<span aria-hidden className="relative">
						<span className="trove-mark auth-mark block" />
						<span className="auth-bloom" />
					</span>
					<span className="text-heading auth-word">Trove</span>
				</div>
				<div ref={card} className="glass-strong auth-card w-full rounded-[22px] p-6 sm:p-7">
					<div key={step} className="animate-rise flex flex-col gap-5">
						<div className="flex flex-col gap-1">
							<h1 className="text-title">{title}</h1>
							{description && <p className="text-body text-muted-foreground">{description}</p>}
						</div>
						{children}
					</div>
				</div>
			</div>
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
