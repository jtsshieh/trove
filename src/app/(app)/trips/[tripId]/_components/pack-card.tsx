import { CheckCircle2 } from "lucide-react";
import type { ReactNode } from "react";

import { ItemDisplay } from "@/components/ui/item-display";
import { cn } from "@/lib/utils";

/**
 * One bag on a Pack-mode checklist (a container or a suitcase): its picture, name and
 * packed count, a progress bar that fills as rows are ticked, then the rows. The card
 * settles into the accent once everything in it is packed.
 */
export function PackCard({
	name,
	imageKey,
	icon,
	meta,
	packed,
	total,
	empty,
	index = 0,
	children,
}: {
	name: string;
	imageKey?: string | null;
	icon: ReactNode;
	meta: ReactNode;
	packed: number;
	total: number;
	empty: string;
	index?: number;
	children: ReactNode;
}) {
	const complete = total > 0 && packed === total;

	return (
		<section
			data-slot="card"
			data-complete={complete || undefined}
			className="card-surface animate-rise flex flex-col gap-3 rounded-2xl p-3 transition-shadow duration-(--dur-fast) data-[complete]:shadow-[var(--shadow-card),0_0_0_1.5px_var(--brand)]"
			style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
		>
			<header className="flex items-center gap-3">
				<ItemDisplay size="panel" mode="PictureOnly" name={name} imageKey={imageKey} fallbackIcon={icon} />
				<div className="min-w-0 flex-1">
					<p className="text-heading truncate">{name}</p>
					<p className="text-meta text-muted-foreground tabular-nums">{meta}</p>
				</div>
				<span className={cn("text-label flex shrink-0 items-center gap-1.5 tabular-nums", complete ? "text-brand-ink" : "text-muted-foreground")}>
					{complete && <CheckCircle2 className="text-brand size-4" />}
					{packed}/{total}
				</span>
			</header>

			<div className="recessed h-1.5 overflow-hidden rounded-full">
				<div
					className="bg-brand animate-fill h-full rounded-full transition-[width] duration-(--dur-drawer) ease-(--ease-out)"
					style={{ width: `${total ? (packed / total) * 100 : 0}%` }}
				/>
			</div>

			{total === 0 ? (
				<p className="text-meta text-muted-foreground border-brand/20 rounded-xl border border-dashed py-4 text-center">{empty}</p>
			) : (
				<div className="flex flex-col">{children}</div>
			)}
		</section>
	);
}
