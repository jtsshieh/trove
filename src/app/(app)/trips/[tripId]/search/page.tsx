import { format } from "date-fns";
import { notFound } from "next/navigation";
import React from "react";

import { generateClothingName } from "@/lib/generate-clothing-name";
import { generatePackingGearName } from "@/lib/packing-gear-tile";
import { TripPageHeader } from "../_components/trip-page-header";
import { resolveEssentialItem } from "../_data/essential-item";
import { getFullTrip } from "../_data/fetchers";
import { SearchView } from "./search-view";
import { SearchResult } from "./types";

/** A packed piece's full name ("Away Bigger Carry-On Flex Carry-On"), when there is one. */
const packingName = (item: Parameters<typeof generatePackingGearName>[0] | undefined) => (item ? generatePackingGearName(item) : undefined);

export default async function SearchPage(props: { params: Promise<{ tripId: string }> }) {
	const params = await props.params;
	const trip = await getFullTrip(params.tripId);
	if (!trip) return notFound();

	const clothingProvisionSearchResults: SearchResult[] = trip.clothingProvisions.map((clothingProvision) => ({
		id: clothingProvision.id,
		type: "clothing",
		name: generateClothingName(clothingProvision.clothing),
		container: packingName(clothingProvision.containerProvision?.container),
		luggage: packingName(clothingProvision.containerProvision?.luggageProvision?.luggage),
		otherMatchers: clothingProvision.day ? [format(clothingProvision.day, "LLLL dd y")] : [],

		clothingDay: clothingProvision.day ?? undefined,
	}));

	const essentialProvisionSearchResults: SearchResult[] = trip.essentialProvisions.map((essentialProvision) => {
		const item = resolveEssentialItem(essentialProvision);
		return {
			id: essentialProvision.id,
			type: "essential",
			name: item.name,
			container: packingName(essentialProvision.containerProvision?.container),
			luggage: packingName(essentialProvision.containerProvision?.luggageProvision?.luggage),
			otherMatchers: [item.kind],

			essentialKind: item.kind,
		};
	});

	const containerProvisionSearchResults: SearchResult[] = trip.containerProvisions.map((containerProvision) => ({
		id: containerProvision.id,
		type: "container",
		name: generatePackingGearName(containerProvision.container),
		luggage: packingName(containerProvision.luggageProvision?.luggage),
		otherMatchers: [],

		containerType: containerProvision.container.type,

		provisionNames: [
			...containerProvision.clothingProvisions.map((provision) => generateClothingName(provision.clothing)),
			...containerProvision.essentialProvisions.map((provision) => resolveEssentialItem(provision).name),
		],
	}));

	const luggageProvisionSearchResults: SearchResult[] = trip.luggageProvisions.map((luggageProvision) => ({
		id: luggageProvision.id,
		type: "luggage",
		name: generatePackingGearName(luggageProvision.luggage),
		otherMatchers: [],

		containers: Object.fromEntries([
			...luggageProvision.containerProvisions.map((containerProvision) => [
				generatePackingGearName(containerProvision.container),
				[
					...containerProvision.clothingProvisions.map((provision) => generateClothingName(provision.clothing)),
					...containerProvision.essentialProvisions.map((provision) => resolveEssentialItem(provision).name),
				],
			]),
		]),
	}));

	const searchResults = [
		...luggageProvisionSearchResults,
		...containerProvisionSearchResults,
		...clothingProvisionSearchResults,
		...essentialProvisionSearchResults,
	];

	return (
		<>
			<TripPageHeader title="Search" />
			<SearchView searchResults={searchResults} />
		</>
	);
}
