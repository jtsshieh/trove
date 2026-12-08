"use client";

import { animate } from "motion/react";
import { useEffect, useRef } from "react";

/**
 * The dashboard's big "how ready is this trip" dial, drawing itself in on arrival.
 * Server and client render the same empty arc (no motion state in the markup, so
 * hydration matches); after mount the arc animates to `value`, or snaps there under
 * reduced motion.
 */
export function ReadyRing({ value, label, className }: { value: number; label: string; className?: string }) {
	const pct = Math.round(value * 100);
	const arc = useRef<SVGCircleElement>(null);
	const shown = useRef(0);

	useEffect(() => {
		const el = arc.current;
		if (!el) return;
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const from = shown.current;
		shown.current = value;
		if (reduce) {
			el.style.strokeDashoffset = String(1 - value);
			return;
		}
		const controls = animate(from, value, {
			type: "spring",
			stiffness: 60,
			damping: 18,
			delay: from === 0 ? 0.25 : 0,
			onUpdate: (v) => {
				el.style.strokeDashoffset = String(1 - v);
			},
		});
		return () => controls.stop();
	}, [value]);

	return (
		<div role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label} className={className}>
			<div className="relative size-full">
				<svg viewBox="0 0 120 120" className="size-full -rotate-90">
					<circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-brand/12" />
					<circle
						ref={arc}
						cx="60"
						cy="60"
						r="52"
						fill="none"
						strokeWidth="10"
						strokeLinecap="round"
						pathLength={1}
						strokeDasharray="1 1"
						strokeDashoffset={1}
						className="stroke-brand"
						style={{ opacity: value === 0 ? 0 : 1 }}
					/>
				</svg>
				<div className="absolute inset-0 flex flex-col items-center justify-center">
					<span className="text-title tabular-nums">{pct}%</span>
					<span className="text-eyebrow text-muted-foreground">{label}</span>
				</div>
			</div>
		</div>
	);
}
