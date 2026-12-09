"use client";

import { ArrowRightLeft } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePlacePaths } from "@/lib/places";
import { cn } from "@/lib/utils";

import type { BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";
import { useMoveBathroomUnits } from "@/app/(app)/bathroom/_data/mutations";
import { UNPLACED, type PlaceStock } from "@/app/(app)/bathroom/_data/schemas";

export interface PlaceCount {
	/** A place id, or UNPLACED. */
	key: string;
	name: string;
	count: number;
	stock: PlaceStock;
}

/** A variant's on-hand units by place, in the user's place order, with any unplaced last. */
export function usePlaceCounts(variant: BathroomVariantWithStock): PlaceCount[] {
	const places = usePlacePaths() ?? [];
	const { byPlace } = variant.stock;
	const counts: PlaceCount[] = [];
	for (const place of places) {
		const stock = byPlace[place.id];
		if (stock) counts.push({ key: place.id, name: place.path, count: stock.onHand, stock });
	}
	if (byPlace[UNPLACED]) counts.push({ key: UNPLACED, name: "Unplaced", count: byPlace[UNPLACED].onHand, stock: byPlace[UNPLACED] });
	return counts;
}

/** Where a variant's units are, every place named, Home too: "Home 2 · Dorm 1". */
export function PlaceCounts({ variant, className }: { variant: BathroomVariantWithStock; className?: string }) {
	const counts = usePlaceCounts(variant);
	if (counts.length === 0) return null;
	return (
		<p className={cn("text-meta text-muted-foreground truncate", className)} data-testid="place-counts">
			{counts.map((c, i) => (
				<span key={c.key}>
					{i > 0 && " · "}
					{c.name} <span className="text-foreground font-semibold tabular-nums">{c.count}</span>
				</span>
			))}
		</p>
	);
}

/** Move some of a variant's units from one place to another: from, to, how many. */
export function MoveUnits({ variant, name }: { variant: BathroomVariantWithStock; name: string }) {
	const places = usePlacePaths() ?? [];
	const counts = usePlaceCounts(variant);
	const move = useMoveBathroomUnits();
	const [open, setOpen] = useState(false);
	const [from, setFrom] = useState<string | null>(null);
	const [to, setTo] = useState<string | null>(null);
	const [count, setCount] = useState(1);

	// Only worth offering when there's somewhere else to put things.
	if (places.length < 2 && !variant.stock.byPlace[UNPLACED]) return null;

	const source = counts.find((c) => c.key === from) ?? counts[0];
	const targets = places.filter((p) => p.id !== source?.key);
	const target = targets.find((p) => p.id === to) ?? targets[0];
	const max = source?.count ?? 0;
	const amount = Math.min(Math.max(1, count), Math.max(1, max));

	function reset() {
		setFrom(null);
		setTo(null);
		setCount(1);
	}

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!source || !target) return;
		try {
			await move.mutateAsync({
				variantId: variant.id,
				input: { fromPlaceId: source.key === UNPLACED ? null : source.key, toPlaceId: target.id, count: amount },
			});
			setOpen(false);
			reset();
		} catch {
			// onError toast already shown; keep it open for a retry.
		}
	}

	return (
		<Popover
			open={open}
			onOpenChange={(next) => {
				if (!next) reset();
				setOpen(next);
			}}
		>
			<PopoverTrigger
				render={
					<Button size="icon-sm" variant="ghost" className="h-8 w-8" disabled={counts.length === 0} aria-label={`Move ${name}`} title="Move between places" />
				}
			>
				<ArrowRightLeft />
			</PopoverTrigger>
			<PopoverContent align="end" className="w-64 gap-3 p-3">
				<form onSubmit={submit} className="flex flex-col gap-3">
					<div>
						<PopoverTitle className="text-heading">Move</PopoverTitle>
						<p className="text-meta text-muted-foreground truncate">{name}</p>
					</div>
					<div className="grid grid-cols-2 gap-2">
						<div className="flex flex-col gap-1">
							<Label className="text-meta text-muted-foreground">From</Label>
							<Select
								value={source?.key ?? null}
								onValueChange={(next) => setFrom(next as string)}
								items={counts.map((c) => ({ value: c.key, label: `${c.name} (${c.count})` }))}
							>
								<SelectTrigger className="w-full" aria-label="From">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{counts.map((c) => (
										<SelectItem key={c.key} value={c.key}>
											{c.name} ({c.count})
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="flex flex-col gap-1">
							<Label className="text-meta text-muted-foreground">To</Label>
							<Select value={target?.id ?? null} onValueChange={(next) => setTo(next as string)} items={targets.map((p) => ({ value: p.id, label: p.path }))}>
								<SelectTrigger className="w-full" aria-label="To">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{targets.map((p) => (
										<SelectItem key={p.id} value={p.id}>
											{p.path}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
					<div className="flex items-center gap-2">
						<Label className="text-meta text-muted-foreground flex-1">How many</Label>
						<Input
							type="number"
							min={1}
							max={max}
							value={amount}
							onChange={(event) => setCount(Math.max(1, Math.trunc(+event.target.value) || 1))}
							className="h-8 w-16 text-center"
							aria-label="How many to move"
						/>
					</div>
					<Button type="submit" loading={move.isPending} disabled={!source || !target}>
						Move {amount}
					</Button>
				</form>
			</PopoverContent>
		</Popover>
	);
}
