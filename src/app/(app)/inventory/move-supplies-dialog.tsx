"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useBulkTransition } from "@/lib/places-board";
import type { PlacePath } from "@/lib/place-paths";

import { dropChanges, partMoves, supplyParts, supplyTitle, type Row, type SupplyPart, type SupplyRow } from "./board-model";
import { useMoveSupplies } from "./supplies";

/** A drop to sort out: what was dragged, and where to. */
export interface PendingMove {
	rows: Row[];
	supplies: SupplyRow[];
	to: PlacePath;
}

const KINDS: SupplyPart["kind"][] = ["inUse", "stored", "toWash", "refills"];

/** The parts of every supply moving, gathered by kind: one choice per kind. */
function kindsOf(supplies: SupplyRow[], to: PlacePath, paths: PlacePath[]) {
	const all = supplies.flatMap((s) => supplyParts(s, to.id, paths));
	return KINDS.map((kind) => {
		const parts = all.filter((p) => p.kind === kind);
		return { kind, parts, label: parts[0]?.label ?? "", count: parts.reduce((n, p) => n + p.count, 0), byDefault: parts.every((p) => p.byDefault) };
	}).filter((k) => k.count > 0);
}

/**
 * Asks what a drop means when a supply has more than one kind of unit here: the
 * bottle in use, the stored ones, the refill pouches. What would move without
 * asking comes ticked; the one in use only within its own place. One supply gets
 * a count per kind, so "2 of the 3 stored" works too.
 */
export function MoveSuppliesDialog({
	pending,
	paths,
	onClose,
	onMoved,
}: {
	pending: PendingMove | null;
	paths: PlacePath[];
	onClose: () => void;
	onMoved: () => void;
}) {
	return (
		<Dialog open={!!pending} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-sm">
				{pending && <MoveSuppliesForm pending={pending} paths={paths} onClose={onClose} onMoved={onMoved} />}
			</DialogContent>
		</Dialog>
	);
}

function MoveSuppliesForm({ pending, paths, onClose, onMoved }: { pending: PendingMove; paths: PlacePath[]; onClose: () => void; onMoved: () => void }) {
	const { rows, supplies, to } = pending;
	const kinds = kindsOf(supplies, to, paths);
	const single = supplies.length === 1;
	const [counts, setCounts] = useState<Record<string, number>>(() => Object.fromEntries(kinds.map((k) => [k.kind, k.byDefault ? k.count : 0])));
	const bulk = useBulkTransition();
	const move = useMoveSupplies();
	const busy = bulk.isPending || move.isPending;
	const units = Object.values(counts).reduce((n, c) => n + c, 0) + rows.reduce((n, r) => n + r.quantity, 0);
	const name = single ? [supplyTitle(supplies[0].product), supplies[0].detail].filter(Boolean).join(" · ") : `${supplies.length} supplies`;

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		try {
			const changes = dropChanges(rows, to.id);
			if (changes.length) await bulk.mutateAsync({ changes });
			const moves = kinds.flatMap((k) => {
				let left = counts[k.kind] ?? 0;
				return k.parts.flatMap((part) => {
					const n = Math.min(left, part.count);
					left -= n;
					return n > 0 ? partMoves(part, n) : [];
				});
			});
			const moved = await move.run(moves, to.id);
			toast.success(`Moved ${moved + rows.reduce((n, r) => n + r.quantity, 0)} to ${to.path}`);
			onMoved();
			onClose();
		} catch {
			// The mutation already showed a toast; keep it open for a retry.
		}
	}

	return (
		<form onSubmit={submit} className="flex flex-col gap-4" data-testid="move-supplies">
			<DialogHeader>
				<DialogTitle>Move to {to.name}</DialogTitle>
				<DialogDescription className="truncate">
					{name}
					{rows.length > 0 && ` and ${rows.length} ${rows.length === 1 ? "thing" : "things"}`}
				</DialogDescription>
			</DialogHeader>
			<div className="flex flex-col gap-1">
				{kinds.map((k) => {
					const n = counts[k.kind] ?? 0;
					const set = (next: number) => setCounts((c) => ({ ...c, [k.kind]: Math.max(0, Math.min(k.count, next)) }));
					return (
						<label key={k.kind} className="hover:bg-accent/60 flex min-h-11 items-center gap-3 rounded-lg px-2">
							<Checkbox checked={n > 0} onCheckedChange={(on) => set(on ? k.count : 0)} />
							<span className="text-label flex-1">
								{k.label}
								{k.kind === "inUse" && !k.byDefault && <span className="text-meta text-muted-foreground block">Stays where it's used unless ticked</span>}
							</span>
							{single && k.count > 1 ? (
								<Input
									type="number"
									min={0}
									max={k.count}
									value={n}
									onChange={(e) => set(Math.trunc(+e.target.value) || 0)}
									className="h-8 w-16 text-center"
									aria-label={`How many ${k.label.toLowerCase()}`}
								/>
							) : null}
							<span className="text-meta text-muted-foreground w-10 text-right tabular-nums">of {k.count}</span>
						</label>
					);
				})}
			</div>
			<DialogFooter>
				<Button type="submit" loading={busy} disabled={units === 0}>
					Move {units}
				</Button>
			</DialogFooter>
		</form>
	);
}
