import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * A settings group: its heading and a one-line description beside (or above, on
 * phones) a card of rows.
 */
export function SettingsSection({
	title,
	description,
	children,
	tone,
	index = 0,
}: {
	title: string;
	description?: string;
	children: ReactNode;
	tone?: "danger";
	index?: number;
}) {
	return (
		<section className="animate-rise grid gap-3 md:grid-cols-[200px_1fr] md:gap-8" style={{ animationDelay: `${index * 50}ms` }}>
			<div className="px-1 md:pt-3">
				<h2 className={cn("text-heading", tone === "danger" && "text-destructive")}>{title}</h2>
				{description && <p className="text-meta text-muted-foreground mt-0.5">{description}</p>}
			</div>
			<div
				className={cn(
					"card-surface flex flex-col overflow-hidden rounded-[16px]",
					tone === "danger" && "shadow-[0_0_0_0.5px_color-mix(in_oklch,var(--destructive)_35%,transparent),0_1px_2px_rgb(0_0_0/0.04)]",
				)}
			>
				{children}
			</div>
		</section>
	);
}

/** One setting: what it is on the left, its control on the right. Stacks on phones. */
export function SettingsRow({
	label,
	description,
	htmlFor,
	children,
	className,
}: {
	label: ReactNode;
	description?: ReactNode;
	htmlFor?: string;
	children?: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex flex-col gap-2.5 px-4 py-3.5 not-first:border-t not-first:border-black/[0.06] sm:flex-row sm:items-center sm:justify-between sm:gap-6",
				className,
			)}
		>
			<div className="min-w-0">
				<label htmlFor={htmlFor} className="text-body block font-medium">
					{label}
				</label>
				{description && <p className="text-meta text-muted-foreground">{description}</p>}
			</div>
			{children && <div className="flex shrink-0 items-center gap-2 sm:justify-end">{children}</div>}
		</div>
	);
}
