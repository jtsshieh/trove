"use client";

import { motion, useReducedMotion } from "motion/react";

/** The dashboard's big "how ready is this trip" dial, drawing itself in on arrival. */
export function ReadyRing({ value, label, className }: { value: number; label: string; className?: string }) {
	const reduce = useReducedMotion();
	const pct = Math.round(value * 100);

	return (
		<div role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label} className={className}>
			<div className="relative size-full">
				<svg viewBox="0 0 120 120" className="size-full -rotate-90">
					<circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-brand/12" />
					<motion.circle
						cx="60"
						cy="60"
						r="52"
						fill="none"
						strokeWidth="10"
						strokeLinecap="round"
						className="stroke-brand"
						initial={{ pathLength: reduce ? value : 0 }}
						animate={{ pathLength: value }}
						transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 60, damping: 18, delay: 0.25 }}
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
