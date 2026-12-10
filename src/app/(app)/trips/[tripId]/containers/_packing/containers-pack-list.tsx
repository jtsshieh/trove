"use client";

import type { ClothingProvision } from "@/generated/prisma/client";
import { ContainerType } from "@/generated/prisma/enums";
import { Box } from "lucide-react";
import React from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { generateClothingName } from "@/lib/generate-clothing-name";

import { PackCard } from "../../_components/pack-card";
import { essentialRecordId, resolveEssentialItem } from "../../_data/essential-item";
import type { ContainerPackingBoard } from "./_data/fetchers";
import { ClothingPackItem, EssentialPackItem } from "./pack-items";
import { primaryImageKey, type ClothingWithImages } from "@/lib/item-images";
import { generatePackingGearName } from "@/lib/packing-gear-tile";

interface ContainerProvisionListProps {
	tripId: string;
	trip: ContainerPackingBoard;
}

type ClothingRow = ClothingProvision & { clothing: ClothingWithImages };

/**
 * Collapse identical clothing provisions (same clothingId) in a container into one
 * representative + a ×count, preserving order — so the packing view reads like the
 * provisioning board's stacks. Display-only: toggling the rep flips just the rep.
 */
function stackClothing(provisions: ClothingRow[]): { rep: ClothingRow; count: number }[] {
	const rows: { rep: ClothingRow; count: number }[] = [];
	const indexByClothing = new Map<string, number>();
	for (const p of provisions) {
		const at = indexByClothing.get(p.clothingId);
		if (at !== undefined) rows[at].count += 1;
		else {
			indexByClothing.set(p.clothingId, rows.length);
			rows.push({ rep: p, count: 1 });
		}
	}
	return rows;
}

export function ContainerPackList({ tripId, trip }: ContainerProvisionListProps) {
	if (trip.containerProvisions.length === 0) {
		return <EmptyState icon={<Box />} title="No containers to pack" description="Add containers on the Provision step first." />;
	}

	return (
		<div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
			{trip.containerProvisions.map((containerProvision, index) => (
				<ContainerPackCard key={containerProvision.id} index={index} tripId={tripId} containerProvision={containerProvision} />
			))}
		</div>
	);
}

function ContainerPackCard({
	tripId,
	containerProvision,
	index,
}: {
	tripId: string;
	index: number;
	containerProvision: ContainerPackingBoard["containerProvisions"][number];
}) {
	const isClothes = containerProvision.container.type === ContainerType.Clothes;

	const provisions = isClothes ? containerProvision.clothingProvisions : containerProvision.essentialProvisions;

	const packed = provisions.reduce((prev, provision) => (provision.packed ? prev + 1 : prev), 0);
	const toPack = provisions.length;

	return (
		<PackCard
			index={index}
			name={generatePackingGearName(containerProvision.container)}
			imageKey={primaryImageKey(containerProvision.container)}
			icon={<Box />}
			meta={containerProvision.container.type}
			packed={packed}
			total={toPack}
			empty="Nothing in this container yet."
		>
			{isClothes
				? stackClothing(containerProvision.clothingProvisions).map(({ rep, count }) => (
						<ClothingPackItem
							key={rep.id}
							tripId={tripId}
							clothingProvisionId={rep.id}
							clothingName={generateClothingName(rep.clothing)}
							imageKey={primaryImageKey(rep.clothing)}
							packed={rep.packed}
							count={count}
						/>
					))
				: containerProvision.essentialProvisions.map((provision) => {
						const item = resolveEssentialItem(provision);
						return (
							<EssentialPackItem
								key={provision.id}
								tripId={tripId}
								essentialProvisionId={provision.id}
								essentialName={item.name}
								imageKey={item.imageKey}
								packed={provision.packed}
								kind={item.kind}
								unitId={provision.unitId}
								decant={item.decant && { phrase: item.decant.phrase, out: !!provision.decantOutAt }}
								recordId={essentialRecordId(provision)}
							/>
						);
					})}
		</PackCard>
	);
}
