import { Luggage } from "lucide-react";
import React from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { generateClothingName } from "@/lib/generate-clothing-name";

import { PackCard } from "../../_components/pack-card";
import { essentialRecordId, resolveEssentialItem } from "../../_data/essential-item";

import type { LuggagePackingBoard } from "./_data/api";
import { ContainerPackItem } from "./container-item";
import { DirectPackItem } from "./direct-item";
import { primaryImageKey } from "@/lib/item-images";
import { generatePackingGearName } from "@/lib/packing-gear-tile";

interface LuggagePackListProps {
	tripId: string;
	trip: LuggagePackingBoard;
}

export function LuggagePackList({ tripId, trip }: LuggagePackListProps) {
	if (trip.luggageProvisions.length === 0) {
		return <EmptyState icon={<Luggage />} title="No suitcases to pack" description="Add suitcases on the Provision step first." />;
	}

	return (
		<div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
			{trip.luggageProvisions.map((luggageProvision, index) => {
				const containers = luggageProvision.containerProvisions;
				// Direct items packed straight into this suitcase (no container).
				const directItems = [
					...luggageProvision.clothingProvisions.map((p) => ({
						id: p.id,
						kind: "clothing" as const,
						name: generateClothingName(p.clothing),
						imageKey: primaryImageKey(p.clothing),
						packed: p.packed,
						essentialKind: undefined,
						unitId: null as string | null,
						decant: null as { phrase: string; out: boolean } | null,
						recordId: null as string | null,
					})),
					...luggageProvision.essentialProvisions.map((p) => {
						const item = resolveEssentialItem(p);
						return {
							id: p.id,
							kind: "essential" as const,
							name: item.name,
							imageKey: item.imageKey,
							packed: p.packed,
							essentialKind: item.kind,
							unitId: p.unitId,
							decant: item.decant && { phrase: item.decant.phrase, out: !!p.decantOutAt },
							recordId: essentialRecordId(p),
						};
					}),
				];
				const packed = containers.reduce((prev, cp) => (cp.packed ? prev + 1 : prev), 0) + directItems.reduce((prev, it) => (it.packed ? prev + 1 : prev), 0);
				const toPack = containers.length + directItems.length;
				return (
					<PackCard
						key={luggageProvision.id}
						index={index}
						name={generatePackingGearName(luggageProvision.luggage)}
						imageKey={primaryImageKey(luggageProvision.luggage)}
						icon={<Luggage />}
						meta={`${toPack} ${toPack === 1 ? "thing" : "things"} to pack`}
						packed={packed}
						total={toPack}
						empty="Nothing in this suitcase yet."
					>
						{containers.map(({ id, container, packed }) => (
							<ContainerPackItem
								key={id}
								tripId={tripId}
								containerProvisionId={id}
								containerName={generatePackingGearName(container)}
								imageKey={primaryImageKey(container)}
								packed={packed}
							/>
						))}
						{directItems.map((item) => (
							<DirectPackItem
								key={item.id}
								tripId={tripId}
								provisionId={item.id}
								kind={item.kind}
								name={item.name}
								imageKey={item.imageKey}
								packed={item.packed}
								essentialKind={item.essentialKind}
								unitId={item.unitId}
								decant={item.decant}
								recordId={item.recordId}
							/>
						))}
					</PackCard>
				);
			})}
		</div>
	);
}
