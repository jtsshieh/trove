"use client";

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PackageOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { variantName } from "@/app/(app)/bathroom/_components/stock-ui";
import { entryTile } from "@/app/(app)/inventory/entry-tile";
import { Thumb } from "@/app/(app)/inventory/place-row";
import { PlaceSelect } from "@/components/places/place-fields";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { generateBathroomName } from "@/lib/generate-bathroom-name";

import type { TripOut, UnpackFate, UnpackInput } from "../_data/unpack";

/**
 * "Unpack": one tap brings everything still out with a trip home, each to the
 * place it came from. The sheet lists what's out first, so the exceptions can be
 * set before confirming: left behind, used up, or put somewhere else.
 */

const tripOutQueryOptions = (tripId: string) =>
	queryOptions({
		queryKey: ["trip-out", tripId],
		queryFn: () => api.get<TripOut>(`/api/trips/${tripId}/unpack`),
	});

type Line = TripOut["holdings"][number] | TripOut["units"][number];
type Fate = "back" | UnpackFate["fate"];

const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"}`;

/** A line's name: the item as its app shows it, a supply with its size. */
function lineName(line: Line) {
	const tile = entryTile(line.item);
	const name = tile.label ?? tile.title;
	if (line.kind !== "unit") return { tile, name, detail: line.quantity > 1 ? `×${line.quantity}` : null };
	// A supply's tile lists all its sizes; the line is one unit of one size.
	const product = line.item.bathroomProduct;
	const size = variantName(line.variant).label;
	return {
		tile,
		name: product ? generateBathroomName(product) : tile.title,
		detail: [size || null, line.opened ? "open" : null].filter(Boolean).join(" · ") || null,
	};
}

/**
 * The trip home page's "Unpack" card: shown while anything is out with the trip,
 * it says how much and opens the review sheet.
 */
export function UnpackCard({ tripId }: { tripId: string }) {
	const { data } = useQuery(tripOutQueryOptions(tripId));
	const [open, setOpen] = useState(false);
	if (!data) return null;
	const count = data.holdings.length + data.units.length;
	if (count === 0) return null;
	return (
		<section
			data-testid="unpack-card"
			className="card-surface animate-rise flex flex-wrap items-center gap-3 rounded-xl px-4 py-3"
			aria-label="Things out with this trip"
		>
			<span className="app-glyph text-brand inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] [&_svg]:size-4.5">
				<PackageOpen />
			</span>
			<div className="flex min-w-0 flex-1 flex-col">
				<p className="text-heading">{things(count)} out with this trip</p>
				<p className="text-meta text-muted-foreground">Back home? Check them all in at once, each to where it came from.</p>
			</div>
			<Button onClick={() => setOpen(true)}>
				<PackageOpen />
				Unpack
			</Button>
			<UnpackSheet tripId={tripId} out={data} open={open} onOpenChange={setOpen} />
		</section>
	);
}

/** The review: each thing out, where it goes back to, and a fate to change; then one confirm. */
function UnpackSheet({ tripId, out, open, onOpenChange }: { tripId: string; out: TripOut; open: boolean; onOpenChange: (open: boolean) => void }) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const [fates, setFates] = useState<Record<string, { fate: Fate; toPlaceId: string | null }>>({});
	const lines: Line[] = [...out.holdings, ...out.units];

	const unpack = useMutation({
		mutationFn: (input: UnpackInput) => api.post<{ back: number; leftBehind: number; usedUp: number; moved: number }>(`/api/trips/${tripId}/unpack`, input),
		onSuccess: (result) => {
			const extra = [
				result.moved && `${result.moved} put elsewhere`,
				result.usedUp && `${result.usedUp} used up`,
				result.leftBehind && `${result.leftBehind} left behind`,
			];
			toast.success(`Unpacked: ${things(result.back + result.moved)} checked in`, { description: extra.filter(Boolean).join(" · ") || undefined });
			onOpenChange(false);
			setFates({});
			// Inventory, the packing boards and this card all read what's out.
			void queryClient.invalidateQueries();
			router.refresh();
		},
		onError: (error) => toast.error(error instanceof ApiError ? error.message : "Something went wrong"),
	});

	const exceptions = Object.entries(fates).flatMap(([key, { fate, toPlaceId }]): UnpackFate[] => {
		if (fate === "back") return [];
		if (fate === "moved") return toPlaceId ? [{ key, fate, toPlaceId }] : [];
		return [{ key, fate }];
	});
	const unplacedMove = Object.values(fates).some((f) => f.fate === "moved" && !f.toPlaceId);

	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent side="right" className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md" data-testid="unpack-sheet">
				<SheetHeader className="border-b pr-12">
					<SheetTitle>Unpack {out.trip.name}</SheetTitle>
					<SheetDescription>Everything goes back where it came from. Change any that didn&apos;t make it home.</SheetDescription>
				</SheetHeader>
				<ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3" aria-label="Out with this trip">
					{lines.map((line) => {
						const { tile, name, detail } = lineName(line);
						const state = fates[line.key] ?? { fate: "back" as Fate, toPlaceId: null };
						const attached = line.kind === "holding" ? line.item.attached.map((a) => entryTile(a).title) : [];
						const set = (next: { fate: Fate; toPlaceId?: string | null }) =>
							setFates((all) => ({ ...all, [line.key]: { fate: next.fate, toPlaceId: next.toPlaceId ?? all[line.key]?.toPlaceId ?? null } }));
						return (
							<li key={line.key} className="raised flex flex-col gap-2 rounded-xl p-2.5" data-testid="unpack-line" data-name={name} data-fate={state.fate}>
								<div className="flex min-w-0 items-center gap-2.5">
									<Thumb content={tile} />
									<div className="flex min-w-0 flex-1 flex-col">
										<span className="text-label truncate font-medium">
											{name}
											{detail && <span className="text-muted-foreground font-normal"> · {detail}</span>}
										</span>
										{attached.length > 0 && <span className="text-meta text-brand-ink truncate">with {attached.join(", ")}</span>}
									</div>
								</div>
								<div className="flex flex-wrap items-center gap-2">
									<Select
										value={state.fate}
										onValueChange={(next) => set({ fate: (next as Fate | null) ?? "back" })}
										items={[
											{ value: "back", label: `Back to ${line.returnTo?.name ?? "no place"}` },
											{ value: "moved", label: "Somewhere else" },
											{ value: "usedUp", label: "Used up" },
											{ value: "leftBehind", label: "Left behind" },
										]}
									>
										<SelectTrigger className="min-w-0 flex-1" aria-label={`What happened to ${name}`}>
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="back">Back to {line.returnTo?.name ?? "no place"}</SelectItem>
											<SelectItem value="moved">Somewhere else</SelectItem>
											<SelectItem value="usedUp">Used up</SelectItem>
											<SelectItem value="leftBehind">Left behind</SelectItem>
										</SelectContent>
									</Select>
									{state.fate === "moved" && (
										<div className="min-w-40 flex-1">
											<PlaceSelect value={state.toPlaceId} onChange={(toPlaceId) => set({ fate: "moved", toPlaceId })} placeholder="Where to" />
										</div>
									)}
								</div>
							</li>
						);
					})}
				</ul>
				<SheetFooter className="border-t">
					<Button loading={unpack.isPending} disabled={unplacedMove} onClick={() => unpack.mutate({ exceptions })} data-testid="unpack-confirm">
						<PackageOpen />
						Check everything in · {lines.length}
					</Button>
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}
