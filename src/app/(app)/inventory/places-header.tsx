"use client";

import { Suspense } from "react";

import { PageTitle } from "@/components/app-shell/header-slots";

import { BoardSkeleton } from "./board-skeleton";
import { PlacesBoard } from "./places-board";

/** The title paints at once; the board streams in behind its own Suspense boundary. */
export function PlacesHeader() {
	return (
		<>
			<PageTitle>Board</PageTitle>
			<Suspense fallback={<BoardSkeleton />}>
				<PlacesBoard />
			</Suspense>
		</>
	);
}
