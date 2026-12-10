"use client";

import { PillBottle, Shirt } from "lucide-react";
import type { ReactNode } from "react";

import type { EssentialKind } from "@/generated/prisma/enums";

import { Checkbox } from "@/components/ui/checkbox";
import { ItemDisplay } from "@/components/ui/item-display";
import { cn } from "@/lib/utils";

import { useEssentialCheckout } from "../../_data/essential-checkout";
import { useSuggestPackSetMates, useTripLinks } from "../../_data/item-links";
import { useMarkClothingProvisionPacked, useMarkEssentialProvisionPacked } from "./_data/mutations";

function PackRow({
	id,
	name,
	imageKey,
	fallbackIcon,
	packed,
	isLoading,
	count = 1,
	onToggle,
	trailing,
	meta,
}: {
	id: string;
	name: string;
	/** A line under the name (what's attached to it). */
	meta?: ReactNode;
	imageKey?: string | null;
	fallbackIcon: ReactNode;
	packed: boolean;
	isLoading: boolean;
	/** How many identical provisions this row stands in for (display-only ×N). */
	count?: number;
	onToggle: (checked: boolean) => void;
	/** Extra control at the row's end (e.g. a bathroom check-out badge). */
	trailing?: ReactNode;
}) {
	return (
		<label
			htmlFor={id}
			className={cn(
				"group/row -mx-1.5 flex items-center gap-3 rounded-lg px-1.5 py-1.5 transition-colors duration-[var(--dur-fast)] outline-none hover-hover:hover:bg-surface-sunken has-[:focus-visible]:bg-surface-sunken motion-safe:active:scale-[0.99]",
				isLoading && "opacity-60",
			)}
		>
			<Checkbox id={id} checked={packed} disabled={isLoading} onCheckedChange={(checked) => onToggle(Boolean(checked))} className="size-5 rounded-md" />
			<ItemDisplay
				size="chip"
				name={name}
				imageKey={imageKey}
				fallbackIcon={fallbackIcon}
				meta={meta}
				className={cn("flex-1 transition-opacity duration-[var(--dur-fast)]", packed && "opacity-50 [&_span]:line-through")}
			/>
			{count > 1 && (
				<span
					data-testid="pack-stack-count"
					className="bg-brand text-brand-foreground shrink-0 rounded-full px-1.5 py-0.5 text-[0.65rem] font-semibold tabular-nums"
					title={`${count} units`}
				>
					×{count}
				</span>
			)}
			{trailing}
		</label>
	);
}

export function ClothingPackItem({
	tripId,
	clothingProvisionId,
	clothingName,
	imageKey,
	packed,
	count = 1,
}: {
	tripId: string;
	clothingProvisionId: string;
	clothingName: string;
	imageKey?: string | null;
	packed: boolean;
	/** Identical clothing provisions are collapsed into one ×N row (display-only). */
	count?: number;
}) {
	const mutation = useMarkClothingProvisionPacked(tripId);

	return (
		<PackRow
			id={clothingProvisionId}
			name={clothingName}
			imageKey={imageKey}
			fallbackIcon={<Shirt />}
			packed={packed}
			isLoading={mutation.isPending}
			count={count}
			onToggle={(checked) => {
				mutation.mutate({ id: clothingProvisionId, packed: checked });
			}}
		/>
	);
}

export function EssentialPackItem({
	tripId,
	essentialProvisionId,
	essentialName,
	imageKey,
	packed,
	kind,
	unitId,
	decant,
	recordId,
}: {
	tripId: string;
	essentialProvisionId: string;
	essentialName: string;
	imageKey?: string | null;
	packed: boolean;
	kind: EssentialKind;
	/** The item's own record (an electronic's id), for what's attached to it and its set. */
	recordId?: string | null;
	/** Set when a bathroom unit is already checked out for this provision. */
	unitId: string | null;
	/** The travel bottle it's decanted into, which checks out in its place. */
	decant?: { phrase: string; out: boolean } | null;
}) {
	const mutation = useMarkEssentialProvisionPacked(tripId);
	const checkout = useEssentialCheckout({
		tripId,
		provisionId: essentialProvisionId,
		name: essentialName,
		essentialKind: kind,
		unitId,
		decant,
	});
	const links = useTripLinks();
	const suggestSetMates = useSuggestPackSetMates(tripId);

	return (
		<>
			<PackRow
				id={essentialProvisionId}
				name={essentialName}
				imageKey={imageKey}
				fallbackIcon={<PillBottle />}
				packed={packed}
				isLoading={mutation.isPending}
				meta={links.withLine(recordId)}
				onToggle={(checked) => {
					mutation.mutate({ id: essentialProvisionId, packed: checked });
					checkout.onPacked(checked);
					if (checked) void suggestSetMates(recordId);
				}}
				trailing={checkout.badge}
			/>
			{checkout.dialog}
		</>
	);
}
