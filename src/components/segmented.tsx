"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";

import { Glider, useGlide, useHoverTarget } from "@/components/glider";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
	value: T;
	label?: ReactNode;
	icon?: ReactNode;
	title?: string;
}

/**
 * A compact segmented control: a recessed track with the chosen option as a
 * raised pill that slides to its new place on a spring. A faint hover pill
 * follows the pointer between options. Arrow keys move the choice, as with
 * native radios.
 */
export function Segmented<T extends string>({
	value,
	onValueChange,
	options,
	className,
	label,
	disabled,
}: {
	/** Nothing chosen yet is allowed: pass a value no option has (e.g. ""). */
	value: T;
	onValueChange: (value: T) => void;
	options: SegmentedOption<T>[];
	className?: string;
	label?: string;
	disabled?: boolean;
}) {
	const [group, setGroup] = useState<HTMLDivElement | null>(null);
	const refs = useRef<(HTMLButtonElement | null)[]>([]);
	const pill = useGlide(
		group,
		useCallback((c: HTMLElement) => c.querySelector('[aria-checked="true"]'), []),
	);
	const hover = useHoverTarget(
		"[role=radio]",
		useCallback((el: Element) => el.getAttribute("aria-checked") === "true", []),
	);
	const hoverBox = useGlide(group, hover.pick);

	const move = (from: number, dir: 1 | -1) => {
		const n = (from + dir + options.length) % options.length;
		onValueChange(options[n].value);
		refs.current[n]?.focus();
	};

	return (
		<div
			ref={setGroup}
			role="radiogroup"
			aria-label={label}
			aria-disabled={disabled || undefined}
			{...hover.handlers}
			className={cn(
				"recessed relative inline-flex h-8 shrink-0 items-center gap-0.5 rounded-(--control-radius) p-[2px] whitespace-nowrap aria-disabled:pointer-events-none aria-disabled:opacity-50",
				className,
			)}
		>
			<Glider state={hoverBox} className="rounded-[7px] bg-white/55" />
			<Glider state={pill} className="pill rounded-[7px]" />
			{options.map((option, i) => {
				const active = option.value === value;
				// With nothing chosen, the first option is the one Tab lands on.
				const focusable = active || (i === 0 && !options.some((o) => o.value === value));
				return (
					<button
						key={option.value}
						ref={(el) => {
							refs.current[i] = el;
						}}
						type="button"
						role="radio"
						aria-checked={active}
						aria-label={typeof option.label === "string" ? undefined : option.title}
						tabIndex={focusable ? 0 : -1}
						disabled={disabled}
						title={option.title}
						onClick={() => onValueChange(option.value)}
						onKeyDown={(e) => {
							if (e.key === "ArrowRight" || e.key === "ArrowDown") {
								e.preventDefault();
								move(i, 1);
							} else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
								e.preventDefault();
								move(i, -1);
							}
						}}
						className={cn(
							"group relative inline-flex h-full items-center rounded-[7px] px-2.5 text-[13px] font-medium outline-none focus-visible:shadow-[var(--focus-ring)] [&_svg]:size-4",
							active ? "text-brand-ink [&_svg]:text-brand" : "text-muted-foreground hover:text-foreground",
						)}
					>
						{/* Shrinks on press. Kept off the button itself, whose box the pills measure. */}
						<span className="relative inline-flex items-center gap-1.5 transition-transform duration-(--dur-fast) group-active:scale-[0.96]">
							{option.icon}
							{option.label !== undefined && <span>{option.label}</span>}
						</span>
					</button>
				);
			})}
		</div>
	);
}
