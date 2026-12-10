"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, PillBottle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { BathroomForm, BottleHolds, BottleStyle } from "@/generated/prisma/enums";
import { ApiError } from "@/lib/api/errors";
import { bottleFits } from "@/lib/liquids-compliance";
import { bottleDescription, generatePackingGearName } from "@/lib/packing-gear-tile";
import { cn } from "@/lib/utils";

import { setDecant } from "./_data/api";
import { essentialsBoardKeys } from "./_data/queries";

/** One of the user's travel bottles, as the picker offers it. */
export interface BoardBottle {
	id: string;
	name: string;
	line: string | null;
	brandName: string | null;
	capacityMl: number | null;
	style: BottleStyle | null;
	holds: BottleHolds | null;
	quantity: number;
}

/**
 * "Decant into…" on a toiletry's tile: pick one of your travel bottles that
 * suits its form (a cream jar isn't for a spray) and how much goes in. A bottle
 * holds one product per trip, so ones already holding something here are
 * shown taken. Filling past a bottle's capacity warns but is allowed, in case
 * the capacity on record is off.
 */
export function DecantPicker({
	tripId,
	provisionId,
	productName,
	form,
	productMl,
	current,
	out,
	bottles,
	taken,
}: {
	tripId: string;
	provisionId: string;
	productName: string;
	form: BathroomForm | null;
	/** The product's own size, the most there is to decant. */
	productMl: number | null;
	current: { containerId: string; fillMl: number | null } | null;
	/** Its bottle is checked out with the trip, so it can't change now. */
	out: boolean;
	bottles: BoardBottle[];
	/** Copies of each bottle already holding something else on this trip. */
	taken: Map<string, number>;
}) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const [open, setOpen] = React.useState(false);
	const [bottleId, setBottleId] = React.useState<string | null>(current?.containerId ?? null);
	const [fill, setFill] = React.useState<string>(current?.fillMl != null ? String(Math.round(current.fillMl)) : "");

	const fitting = bottles.filter((b) => bottleFits(b, form)).sort((a, b) => (a.capacityMl ?? Infinity) - (b.capacityMl ?? Infinity));
	const chosen = fitting.find((b) => b.id === bottleId) ?? null;
	const fillMl = fill.trim() === "" ? null : Number(fill);
	const overfill = chosen?.capacityMl != null && fillMl != null && fillMl > chosen.capacityMl;

	const save = useMutation({
		mutationFn: (containerId: string | null) => setDecant(provisionId, { containerId, fillMl: containerId && fillMl && fillMl > 0 ? fillMl : null }),
		onSuccess: (_, containerId) => {
			toast.success(containerId ? `Decanted into ${chosen ? generatePackingGearName(chosen) : "the bottle"}` : "No longer decanted");
			setOpen(false);
			void queryClient.invalidateQueries({ queryKey: essentialsBoardKeys.board(tripId) });
			// The compliance panel is server-rendered: re-judge the bags.
			router.refresh();
		},
		onError: (error) => toast.error(error instanceof ApiError ? error.message : "Something went wrong"),
	});

	function choose(bottle: BoardBottle) {
		setBottleId(bottle.id);
		// Start full: as much as the bottle (or the product) holds.
		if (fill.trim() === "" && bottle.capacityMl != null) setFill(String(Math.round(Math.min(bottle.capacityMl, productMl ?? Infinity))));
	}

	function onOpenChange(next: boolean) {
		setOpen(next);
		if (next) {
			setBottleId(current?.containerId ?? null);
			setFill(current?.fillMl != null ? String(Math.round(current.fillMl)) : "");
		}
	}

	return (
		<Popover open={open} onOpenChange={onOpenChange}>
			<PopoverTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon-xs"
						className={cn("rounded-full", current && "text-brand")}
						aria-label={current ? `Change the bottle for ${productName}` : `Decant ${productName}`}
						title={out ? "Its bottle is checked out with this trip" : "Decant into a travel bottle"}
						disabled={out}
					>
						<PillBottle className="size-3.5" />
					</Button>
				}
			/>
			<PopoverContent align="end" className="w-80 gap-3 p-3" data-testid="decant-picker">
				<div className="flex flex-col gap-0.5">
					<h3 className="text-heading">Decant into…</h3>
					<p className="text-meta text-muted-foreground">{productName} stays home; the bottle goes on the trip.</p>
				</div>
				{fitting.length === 0 ? (
					<p className="text-meta text-muted-foreground">
						None of your travel bottles suits a {form?.toLowerCase() ?? "product like this"}.{" "}
						<Link href="/gear/containers" className="text-brand-ink underline">
							Add a bottle
						</Link>
					</p>
				) : (
					<div role="radiogroup" aria-label="Bottle" className="flex flex-col gap-1">
						{fitting.map((bottle) => {
							const free = bottle.quantity - (taken.get(bottle.id) ?? 0);
							const on = bottle.id === bottleId;
							const disabled = free < 1 && !on;
							return (
								<button
									key={bottle.id}
									type="button"
									role="radio"
									aria-checked={on}
									disabled={disabled}
									onClick={() => choose(bottle)}
									className={cn(
										"flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors",
										on ? "border-brand bg-brand-subtle" : "hover-hover:hover:bg-surface-sunken border-transparent",
										disabled && "opacity-50",
									)}
								>
									<span className="flex min-w-0 flex-1 flex-col">
										<span className="text-label truncate">{generatePackingGearName(bottle)}</span>
										<span className="text-meta text-muted-foreground">
											{bottleDescription(bottle)}
											{free < 1 ? " · holding something else" : bottle.quantity > 1 ? ` · ${free} of ${bottle.quantity} free` : ""}
										</span>
									</span>
									{on && <Check className="text-brand size-4 shrink-0" />}
								</button>
							);
						})}
					</div>
				)}
				{chosen && (
					<div className="flex flex-col gap-1.5">
						<Label htmlFor={`fill-${provisionId}`}>Fill (mL)</Label>
						<Input
							id={`fill-${provisionId}`}
							type="number"
							inputMode="decimal"
							min={1}
							step="any"
							value={fill}
							onChange={(e) => setFill(e.target.value)}
							placeholder={chosen.capacityMl ? String(Math.round(chosen.capacityMl)) : "How much"}
						/>
						{overfill && (
							<p className="text-meta flex items-center gap-1.5 text-amber-700 dark:text-amber-300" role="alert">
								<TriangleAlert className="size-3.5 shrink-0" /> More than the bottle holds ({Math.round(chosen.capacityMl!)} mL)
							</p>
						)}
					</div>
				)}
				<div className="flex items-center justify-between gap-2">
					{current ? (
						<Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => save.mutate(null)}>
							Don&apos;t decant
						</Button>
					) : (
						<span />
					)}
					<Button type="button" variant="brand" size="sm" loading={save.isPending} disabled={!chosen} onClick={() => save.mutate(chosen!.id)}>
						Decant
					</Button>
				</div>
			</PopoverContent>
		</Popover>
	);
}
