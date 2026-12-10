"use client";

import { PillBottle, Shirt } from "lucide-react";

import type { EssentialKind } from "@/generated/prisma/enums";

import { Checkbox } from "@/components/ui/checkbox";
import { ItemDisplay } from "@/components/ui/item-display";
import { cn } from "@/lib/utils";

import { useEssentialCheckout } from "../../_data/essential-checkout";
import { useSuggestPackSetMates, useTripLinks } from "../../_data/item-links";
import { useMarkClothingPacked, useMarkEssentialPacked } from "./_data/mutations";

/**
 * A packed-toggleable row for a direct ("containerless") item packed straight into
 * a suitcase. Mirrors `ContainerPackItem`; routes the toggle to the clothing or
 * essential packed endpoint based on `kind`.
 */
export function DirectPackItem({
	tripId,
	provisionId,
	kind,
	name,
	imageKey,
	packed,
	essentialKind,
	unitId,
	decant,
	recordId,
}: {
	/** An essential's own record (an electronic's id), for what's attached to it and its set. */
	recordId?: string | null;
	tripId: string;
	provisionId: string;
	kind: "clothing" | "essential";
	name: string;
	imageKey?: string | null;
	packed: boolean;
	/** Resolved essential kind + checked-out unit (for bathroom check-out at packing). */
	essentialKind?: EssentialKind;
	unitId?: string | null;
	/** The travel bottle it's decanted into, which checks out in its place. */
	decant?: { phrase: string; out: boolean } | null;
}) {
	const markClothing = useMarkClothingPacked(tripId);
	const markEssential = useMarkEssentialPacked(tripId);
	const mutation = kind === "clothing" ? markClothing : markEssential;
	const isLoading = mutation.isPending;
	const checkout = useEssentialCheckout({
		tripId,
		provisionId,
		name,
		essentialKind,
		unitId,
		decant,
	});
	const links = useTripLinks();
	const suggestSetMates = useSuggestPackSetMates(tripId);

	return (
		<>
			<label
				htmlFor={provisionId}
				data-testid="luggage-direct-pack-item"
				data-name={name}
				className={cn(
					"group/row -mx-1.5 flex items-center gap-3 rounded-lg px-1.5 py-1.5 transition-colors duration-[var(--dur-fast)] outline-none hover-hover:hover:bg-surface-sunken has-[:focus-visible]:bg-surface-sunken motion-safe:active:scale-[0.99]",
					isLoading && "opacity-60",
				)}
			>
				<Checkbox
					id={provisionId}
					checked={packed}
					disabled={isLoading}
					onCheckedChange={async (checked) => {
						try {
							await mutation.mutateAsync({
								id: provisionId,
								packed: Boolean(checked),
							});
							checkout.onPacked(Boolean(checked));
							if (checked && kind === "essential") void suggestSetMates(recordId);
						} catch {
							// surfaced via the mutation's onError toast
						}
					}}
					className="size-5 rounded-md"
				/>
				<ItemDisplay
					size="chip"
					name={name}
					imageKey={imageKey}
					fallbackIcon={kind === "clothing" ? <Shirt /> : <PillBottle />}
					meta={kind === "essential" ? links.withLine(recordId) : null}
					className={cn("flex-1 transition-opacity duration-[var(--dur-fast)]", packed && "opacity-50 [&_span]:line-through")}
				/>
				{checkout.badge}
			</label>
			{checkout.dialog}
		</>
	);
}
