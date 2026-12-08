import type { ReactNode } from "react";

import { imageSrc } from "@/lib/images";

/**
 * A container's or suitcase's title on its board card: a thumbnail, the name and a
 * meta line. It heads a drop zone rather than being dragged, so it is not a Tile.
 */
export function GearHeading({ name, imageKey, fallbackIcon, meta }: { name: string; imageKey?: string | null; fallbackIcon: ReactNode; meta?: ReactNode }) {
	return (
		<div className="flex min-w-0 flex-1 items-center gap-2.5">
			<div className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg [&>svg]:size-1/2 [&>svg]:opacity-40">
				{imageKey ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img src={imageSrc(imageKey)} alt="" loading="lazy" className="size-full object-cover" />
				) : (
					fallbackIcon
				)}
			</div>
			<div className="flex min-w-0 flex-col">
				<span className="text-heading truncate">{name}</span>
				{meta && <span className="text-meta text-muted-foreground inline-flex items-center gap-1 truncate">{meta}</span>}
			</div>
		</div>
	);
}
