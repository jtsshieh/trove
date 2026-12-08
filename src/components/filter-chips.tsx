"use client";

import { useCallback, useState, type ReactNode } from "react";

import { Glider, useGlide, useHoverTarget } from "@/components/glider";
import { cn } from "@/lib/utils";

export interface FilterChip<T extends string> {
	value: T;
	label: ReactNode;
	/** A count shown after the label, e.g. how many items match. */
	count?: number;
}

const pickChecked = (c: HTMLElement) => c.querySelector('[aria-checked="true"]');
const isChecked = (el: Element) => el.getAttribute("aria-checked") === "true";

/**
 * A row of filter chips (All · Hair Care · Oral Care …). The chosen chip sits on
 * a raised pill that glides to the next choice; under the pointer a soft
 * accent-tinted highlight slides from chip to chip. Scrolls sideways on phones.
 */
export function FilterChips<T extends string>({
	value,
	onValueChange,
	options,
	label,
	className,
}: {
	value: T;
	onValueChange: (value: T) => void;
	options: FilterChip<T>[];
	label: string;
	className?: string;
}) {
	const [group, setGroup] = useState<HTMLDivElement | null>(null);
	const pill = useGlide(group, pickChecked);
	const hover = useHoverTarget("[role=radio]", useCallback(isChecked, []));
	const hoverBox = useGlide(group, hover.pick);

	return (
		<div
			ref={setGroup}
			role="radiogroup"
			aria-label={label}
			{...hover.handlers}
			className={cn("relative -mx-4 flex gap-1 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0", className)}
		>
			<Glider state={hoverBox} className="bg-brand/[0.08] rounded-full" />
			<Glider state={pill} className="pill rounded-full" />
			{options.map((option) => {
				const active = option.value === value;
				return (
					<button
						key={option.value}
						type="button"
						role="radio"
						aria-checked={active}
						onClick={() => onValueChange(option.value)}
						onKeyDown={(e) => {
							const i = options.findIndex((o) => o.value === value);
							const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
							if (!step) return;
							e.preventDefault();
							const next = options[(i + step + options.length) % options.length];
							onValueChange(next.value);
							e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role=radio]")[options.indexOf(next)]?.focus();
						}}
						tabIndex={active ? 0 : -1}
						className={cn(
							"group text-label relative h-7.5 shrink-0 rounded-full px-3 outline-none focus-visible:shadow-[var(--focus-ring)]",
							active ? "text-brand-ink" : "text-muted-foreground hover:text-foreground",
						)}
					>
						<span className="relative inline-flex items-center gap-1.5 transition-transform duration-(--dur-fast) group-active:scale-[0.96]">
							{option.label}
							{option.count !== undefined && (
								<span className={cn("text-meta tabular-nums", active ? "text-brand/70" : "text-muted-foreground/70")}>{option.count}</span>
							)}
						</span>
					</button>
				);
			})}
		</div>
	);
}
