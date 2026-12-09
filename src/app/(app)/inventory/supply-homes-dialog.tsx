"use client";

import { MapPin } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { PlaceSelect } from "@/components/places/place-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Place } from "@/generated/prisma/client";
import type { PlacePath } from "@/lib/place-paths";
import { usePlaces } from "@/lib/places";

import type { BathroomProductWithVariants, SupplyHomeRef } from "@/app/(app)/bathroom/_data/api";
import { useSetSupplyHomes } from "@/app/(app)/bathroom/_data/mutations";

import { restockSource, supplyTitle } from "./board-model";

const NONE = "none";

/**
 * Where a supply is used, location by location: each top-level place (Home, the
 * Dorm) gets at most one home, a room or spot inside it. Its spares wait there
 * too, unless they're kept somewhere else (a toiletry stock under the bed).
 */
export function SupplyHomesForm({ product, paths, onDone }: { product: BathroomProductWithVariants; paths: PlacePath[]; onDone: () => void }) {
	const locations = paths.filter((p) => p.depth === 0);
	const [homes, setHomes] = useState<Record<string, SupplyHomeRef | null>>(() =>
		Object.fromEntries(locations.map((l) => [l.id, product.homes.find((h) => paths.find((p) => p.id === h.placeId)?.topId === l.id) ?? null])),
	);
	const save = useSetSupplyHomes();
	const places = usePlaces();
	const inherited = (home: SupplyHomeRef) => home.stockPlaceId === null && !!restockSource(home.placeId, places);
	const title = supplyTitle(product);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		try {
			await save.mutateAsync({ itemId: product.itemId, homes: Object.values(homes).filter((h): h is SupplyHomeRef => !!h) });
			toast.success(`Saved where ${title} is used`);
			onDone();
		} catch {
			// The mutation already showed a toast; keep it open for a retry.
		}
	}

	return (
		<form onSubmit={submit} className="flex flex-col gap-4" data-testid="supply-homes">
			<DialogHeader>
				<DialogTitle>Where {title} is used</DialogTitle>
				<DialogDescription>
					Its row always shows there, even when it runs out, and a new one goes into use there. Spares wait in the same room, or where that room restocks from,
					unless you say otherwise.
				</DialogDescription>
			</DialogHeader>
			<div className="flex flex-col gap-2">
				{locations.map((location) => {
					const home = homes[location.id];
					const rooms = paths.filter((p) => p.topId === location.id);
					const set = (next: SupplyHomeRef | null) => setHomes((h) => ({ ...h, [location.id]: next }));
					return (
						<section key={location.id} className="raised flex flex-col gap-2 rounded-xl p-3" aria-label={location.name}>
							<div className="flex items-center gap-2">
								<span className="app-glyph text-brand inline-flex size-7 items-center justify-center rounded-[8px] [&_svg]:size-4">
									<MapPin />
								</span>
								<span className="text-label flex-1 font-semibold">{location.name}</span>
								<Select
									value={home?.placeId ?? NONE}
									onValueChange={(v) => set(!v || v === NONE ? null : { placeId: v as string, stockPlaceId: home?.stockPlaceId ?? null })}
									items={[
										{ value: NONE, label: "Not used here" },
										...rooms.map((r) => ({ value: r.id, label: r.depth ? r.path.split(" › ").slice(1).join(" › ") : r.name })),
									]}
								>
									<SelectTrigger className="w-44" aria-label={`Used in ${location.name}`}>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value={NONE}>Not used here</SelectItem>
										{rooms.map((r) => (
											<SelectItem key={r.id} value={r.id} style={{ paddingLeft: `${8 + r.depth * 12}px` }}>
												{r.name}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							{home && (
								<div className="flex flex-col gap-2 pl-9">
									<SparesLine home={home} places={places} paths={paths} />
									<label htmlFor={`spares-${location.id}`} className="text-meta text-muted-foreground flex items-center gap-2">
										<Checkbox
											id={`spares-${location.id}`}
											checked={home.stockPlaceId !== null}
											onCheckedChange={(on) =>
												set({ ...home, stockPlaceId: on ? (home.stockPlaceId ?? restockSource(home.placeId, places)?.from ?? location.id) : null })
											}
											aria-label={`Spares kept elsewhere in ${location.name}`}
										/>
										{inherited(home) ? "Keep its spares somewhere else" : "Spares are kept somewhere else"}
									</label>
									{home.stockPlaceId !== null && (
										<PlaceSelect value={home.stockPlaceId} onChange={(id) => set({ ...home, stockPlaceId: id })} placeholder="Where the spares wait" />
									)}
								</div>
							)}
						</section>
					);
				})}
			</div>
			<DialogFooter>
				<Button type="submit" loading={save.isPending}>
					Save
				</Button>
			</DialogFooter>
		</form>
	);
}

/**
 * Where a home's spares wait when it has no stock of its own: where its room
 * restocks from (that room's own setting or a parent's), else the room itself.
 */
function SparesLine({ home, places, paths }: { home: SupplyHomeRef; places: readonly Place[] | undefined; paths: PlacePath[] }) {
	if (home.stockPlaceId !== null) return null;
	const pathOf = (id: string) => paths.find((p) => p.id === id)?.path ?? "";
	const source = restockSource(home.placeId, places);
	return (
		<p className="text-meta text-muted-foreground" data-testid="spares-line">
			{source ? (
				<>
					Spares wait in <span className="text-foreground font-medium">{pathOf(source.from)}</span>
					{source.setOn === home.placeId ? ", where this room restocks from." : `, where ${pathOf(source.setOn)} restocks from.`}
				</>
			) : (
				<>
					Spares wait in <span className="text-foreground font-medium">{pathOf(home.placeId)}</span> too.
				</>
			)}
		</p>
	);
}
