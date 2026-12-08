"use client";

import type { ReactNode } from "react";
import { Layers, LifeBuoy } from "lucide-react";

import { DropZone } from "@/components/dnd";
import type { ItemDisplaySize } from "@/components/ui/item-display";
import { ProvisionSection } from "@/generated/prisma/enums";
import type { Zone } from "@/lib/dnd/zone";
import { cn } from "@/lib/utils";

import { AddPieces } from "./add-pieces";
import type { BoardProvision } from "./types";

const META: Record<"Universal" | "Backup", { icon: ReactNode; title: string; hint: string }> = {
	Universal: { icon: <Layers />, title: "Every day", hint: "Worn the whole trip" },
	Backup: { icon: <LifeBuoy />, title: "Backup", hint: "Spares, just in case" },
};

/** A day-agnostic lane (Universal or Backup): one titled drop zone. */
export function SectionLane({
	tripId,
	section,
	pieces,
	renderPiece,
	large,
}: {
	tripId: string;
	section: "Universal" | "Backup";
	pieces: BoardProvision[];
	renderPiece: (provision: BoardProvision, index: number, zone: Zone, size: ItemDisplaySize) => ReactNode;
	/** "Large" piece-size mode: prominent picture-on-top cards in a fill grid. */
	large?: boolean;
}) {
	const meta = META[section];
	const zone: Zone = {
		kind: section === ProvisionSection.Universal ? "universal" : "backup",
		ownerId: tripId,
	};

	return (
		<section data-testid="section-lane" data-section={section} aria-label={meta.title} className="min-w-0">
			<DropZone
				zone={zone}
				accepts={["clothing"]}
				className="card-surface data-[drop-target]:bg-accent flex h-full flex-col gap-2 rounded-2xl p-2.5 transition-[background-color,box-shadow] duration-(--dur-fast) ease-(--ease-out) data-[drop-target]:shadow-[var(--shadow-card-hover),0_0_0_1.5px_var(--brand)] sm:p-3"
			>
				<div className="flex min-h-6 items-center gap-2 px-0.5">
					<span className="text-brand [&_svg]:size-4">{meta.icon}</span>
					<h2 className="text-heading">{meta.title}</h2>
					<span className="text-meta text-muted-foreground min-w-0 flex-1 truncate">
						{pieces.length > 0 ? `${pieces.length} ${pieces.length === 1 ? "piece" : "pieces"}` : meta.hint}
					</span>
					<AddPieces target={{ section }} label={meta.title} />
				</div>
				{pieces.length === 0 ? (
					<p className="text-meta text-muted-foreground border-brand/20 flex min-h-10 flex-1 items-center justify-center rounded-xl border border-dashed">
						Drop pieces here
					</p>
				) : (
					<div className={cn(large ? "grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2" : "flex flex-wrap gap-1.5")}>
						{pieces.map((p, i) => renderPiece(p, i, zone, large ? "card" : "chip"))}
					</div>
				)}
			</DropZone>
		</section>
	);
}
