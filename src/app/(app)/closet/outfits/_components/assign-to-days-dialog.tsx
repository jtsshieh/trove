"use client";

import type { Trip } from "@/generated/prisma/client";
import { eachDayOfInterval, format, isSameDay, startOfDay } from "date-fns";
import { CalendarPlus, Luggage } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { useAssignOutfitToDays } from "@/app/(app)/trips/[tripId]/clothing/_data/mutations";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

import type { OutfitWithItems } from "../_data/fetchers";

interface AssignToDaysDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	outfit: OutfitWithItems;
	trips: Trip[];
}

/**
 * Materialize a template onto trip days: pick a trip, then the days within its
 * range. The assign action lives under [tripId], so the trip choice supplies it.
 */
export function AssignToDaysDialog({ open, onOpenChange, outfit, trips }: AssignToDaysDialogProps) {
	const assignToDays = useAssignOutfitToDays();
	const pending = assignToDays.isPending;
	const [tripId, setTripId] = useState<string>(trips[0]?.id ?? "");
	const [days, setDays] = useState<Date[]>([]);

	// Reset selection each time the dialog opens.
	const [resetFor, setResetFor] = useState<{ open: boolean; trips: Trip[] } | null>(null);
	if (resetFor?.open !== open || resetFor.trips !== trips) {
		setResetFor({ open, trips });
		if (open) {
			setTripId(trips[0]?.id ?? "");
			setDays([]);
		}
	}

	const trip = useMemo(() => trips.find((candidate) => candidate.id === tripId), [trips, tripId]);
	const tripDays = useMemo(() => (trip ? eachDayOfInterval({ start: startOfDay(trip.start), end: startOfDay(trip.end) }) : []), [trip]);
	const allChosen = tripDays.length > 0 && days.length === tripDays.length;

	function toggle(day: Date) {
		setDays((prev) => (prev.some((d) => isSameDay(d, day)) ? prev.filter((d) => !isSameDay(d, day)) : [...prev, day]));
	}

	async function assign() {
		if (!trip || days.length === 0) return;
		try {
			await assignToDays.mutateAsync({
				tripId: trip.id,
				input: { outfitId: outfit.id, days },
			});
			toast.success(`Added to ${days.length} day${days.length > 1 ? "s" : ""} of ${trip.name}`);
			onOpenChange(false);
		} catch {
			// onError toast already fired.
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Add to a trip</DialogTitle>
					<DialogDescription>
						Pick the days to wear <span className="text-foreground font-medium">{outfit.name}</span>.
					</DialogDescription>
				</DialogHeader>

				{trips.length === 0 ? (
					<EmptyState icon={<Luggage />} title="No trips yet" description="Create a trip first, then you can assign this outfit to its days." />
				) : (
					<div className="flex flex-col gap-4">
						<div className="space-y-1.5">
							<span className="text-label">Trip</span>
							<Select
								value={tripId}
								onValueChange={(value) => {
									setTripId(value as string);
									setDays([]);
								}}
								disabled={pending}
								// Values are trip ids; items let the trigger show the trip's name.
								items={trips.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
							>
								<SelectTrigger className="w-full">
									<SelectValue placeholder="Choose a trip" />
								</SelectTrigger>
								<SelectContent>
									{trips.map((candidate) => (
										<SelectItem key={candidate.id} value={candidate.id}>
											{candidate.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>

						{trip && (
							<div className="space-y-1.5">
								<div className="flex items-center justify-between">
									<span className="text-label">Days</span>
									<button
										type="button"
										disabled={pending}
										onClick={() => setDays(allChosen ? [] : tripDays)}
										className="text-label text-brand-ink hover:bg-accent rounded-[7px] px-2 py-1 transition-colors"
									>
										{allChosen ? "Clear" : "Every day"}
									</button>
								</div>
								<div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5" role="group" aria-label="Days">
									{tripDays.map((day) => {
										const chosen = days.some((d) => isSameDay(d, day));
										return (
											<button
												key={day.toISOString()}
												type="button"
												aria-pressed={chosen}
												disabled={pending}
												onClick={() => toggle(day)}
												className={cn(
													"group flex flex-col items-start rounded-[10px] px-2.5 py-1.5 text-left transition-[box-shadow,background-color] duration-(--dur-fast) outline-none focus-visible:shadow-[var(--focus-ring)]",
													chosen ? "raised-accent" : "recessed hover:bg-brand/[0.08]",
												)}
											>
												<span className={cn("text-eyebrow uppercase", chosen ? "text-white/75" : "text-muted-foreground")}>{format(day, "EEE")}</span>
												<span className="text-label transition-transform duration-(--dur-fast) group-active:scale-[0.96]">{format(day, "MMM d")}</span>
											</button>
										);
									})}
								</div>
							</div>
						)}
					</div>
				)}

				<DialogFooter>
					<Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button variant="default" loading={pending} disabled={!trip || days.length === 0} onClick={assign}>
						<CalendarPlus />
						Add to {days.length > 0 ? `${days.length} day${days.length > 1 ? "s" : ""}` : "days"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
