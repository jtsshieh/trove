import { notFound } from "next/navigation";
import React from "react";

import { TripPageHeader } from "../_components/trip-page-header";
import { getTrip } from "../_data/fetchers";
import { ManageTrip } from "./manage-trip";

export default async function ManageTripPage(props: { params: Promise<{ tripId: string }> }) {
	const params = await props.params;
	const trip = await getTrip(params.tripId);
	if (!trip) return notFound();

	return (
		<>
			<TripPageHeader title="Manage trip" />
			<ManageTrip trip={trip} />
		</>
	);
}
