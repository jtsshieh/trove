"use client";

import { ArrowUpRight, MapPin } from "lucide-react";
import Link from "next/link";

import { useItemPlace, usePlacePaths } from "@/lib/places";

/**
 * Where an item is, read-only, under its edit dialog's title. Item apps only edit
 * what a thing is; moving it happens in Inventory, which this links to.
 */
export function ItemPlaceLine({ itemId }: { itemId: string | null | undefined }) {
	const placeOf = useItemPlace();
	const paths = usePlacePaths();
	if (!itemId) return null;
	const placeId = placeOf(itemId);
	const path = placeId ? paths?.find((p) => p.id === placeId)?.path : null;
	return (
		<p className="text-meta text-muted-foreground flex items-center gap-1.5" data-testid="item-place-line">
			<MapPin className="size-3.5 shrink-0" />
			<span className="min-w-0 truncate">{path ? `At ${path}` : "In more than one place, or not placed yet"}</span>
			<span aria-hidden>·</span>
			<Link href="/inventory" className="text-brand-ink inline-flex shrink-0 items-center gap-0.5 font-medium hover:underline">
				{path ? "Move in Inventory" : "Place it"}
				<ArrowUpRight className="size-3" />
			</Link>
		</p>
	);
}
