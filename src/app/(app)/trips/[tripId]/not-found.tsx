"use client";

import { MapPinOff } from "lucide-react";
import type { Route } from "next";
import { useParams } from "next/navigation";

import { InShellNotFound } from "@/components/not-found-panel";

// A page that doesn't exist inside a real trip: keeps the trip's header and points
// back to the trip. not-found files get no params, so read them on the client.
export default function TripPageNotFound() {
	const { tripId } = useParams<{ tripId: string }>();
	return (
		<InShellNotFound
			icon={MapPinOff}
			title="Not part of this trip"
			description="This page doesn’t exist for this trip."
			href={`/trips/${tripId}` as Route}
			linkLabel="Back to the trip"
		/>
	);
}
