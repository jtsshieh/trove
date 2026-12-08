"use client";

import type { Trip } from "@/generated/prisma/client";
import type { PropsWithChildren } from "react";
import { toast } from "sonner";

import { BaseCreateEditTripForm, DeleteTripDialog } from "@/app/(app)/trips/trip-dialogs";

function Content({ children }: PropsWithChildren) {
	return <div className="px-5 pb-5">{children}</div>;
}

function Footer({ children }: PropsWithChildren) {
	return <div className="border-border flex justify-end border-t px-5 py-3">{children}</div>;
}

export function ManageTrip({ trip }: { trip: Trip }) {
	return (
		<div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
			<section className="card-surface animate-rise overflow-hidden rounded-2xl">
				<header className="flex flex-col gap-1 px-5 pt-5 pb-4">
					<h2 className="text-title">Details</h2>
					<p className="text-meta text-muted-foreground">Changing the dates can remove what’s planned on days the trip no longer covers.</p>
				</header>
				<BaseCreateEditTripForm
					type="edit"
					trip={trip}
					onSubmit={() => toast.success("Edited the trip successfully")}
					ContentWrapper={Content}
					SubmitWrapper={Footer}
				/>
			</section>
			<section className="card-surface animate-rise flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-center" style={{ animationDelay: "60ms" }}>
				<div className="flex flex-1 flex-col gap-1">
					<h2 className="text-heading">Delete this trip</h2>
					<p className="text-meta text-muted-foreground">Removes the trip and everything planned in it. This can’t be undone.</p>
				</div>
				<DeleteTripDialog trip={trip} />
			</section>
		</div>
	);
}
