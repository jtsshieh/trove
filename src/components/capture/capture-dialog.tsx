"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Plus, Receipt as ReceiptIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import { variantName } from "@/app/(app)/bathroom/_components/stock-ui";
import type { SupplyProduct } from "@/app/(app)/bathroom/_data/api";
import { suppliesQueryOptions } from "@/app/(app)/bathroom/_data/queries";
import { lineTile } from "@/app/(app)/orders/_components/lines";
import type { OrderableItem } from "@/app/(app)/orders/_data/api";
import { orderableItemsQueryOptions } from "@/app/(app)/orders/_data/queries";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useVolumeUnit } from "@/components/volume-unit";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { getApp } from "@/lib/apps";
import { handOff } from "@/lib/capture";
import { generateBathroomName } from "@/lib/generate-bathroom-name";
import type { CaptureResult, ConfirmReceiptInput } from "@/lib/domains/capture/schemas";
import { uploadImageFile } from "@/lib/image-pipeline";
import { orderHref } from "@/lib/orders";
import { matchScore, RECEIPT_APPS, type Receipt, type ReceiptApp } from "@/lib/receipt";

/**
 * "Add from photo": one photo in, and either the app that keeps the thing opens
 * its add dialog filled in, or a receipt comes back to review. Each line is
 * matched to an item already here (or skipped, or added as a new item first);
 * confirming makes the order's lines, and a supply's a bought batch.
 */

type Target = ConfirmReceiptInput["lines"][number]["target"];
interface Candidate {
	key: string;
	name: string;
	where: string;
	target: Target;
}
/** "new" adds it as a new item; "skip" leaves it out; else a candidate's key. */
type Choice = "new" | "skip" | (string & {});
interface DraftLine {
	name: string;
	quantity: number;
	unitPriceCents: number | null;
	listPriceCents: number | null;
	app: ReceiptApp;
	choice: Choice | null;
}
interface Draft {
	store: string;
	orderNumber: string;
	date: string;
	lines: DraftLine[];
}

const DRAFT_KEY = "trove:receipt-draft";
const readDraft = (): Draft | null => {
	try {
		const raw = sessionStorage.getItem(DRAFT_KEY);
		return raw ? (JSON.parse(raw) as Draft) : null;
	} catch {
		return null;
	}
};
const saveDraft = (draft: Draft | null) => (draft ? sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)) : sessionStorage.removeItem(DRAFT_KEY));
export const hasReceiptDraft = () => typeof window !== "undefined" && !!sessionStorage.getItem(DRAFT_KEY);

const draftOf = (receipt: Receipt): Draft => ({
	store: receipt.store ?? "",
	orderNumber: receipt.orderNumber ?? "",
	date: receipt.date ?? "",
	lines: receipt.lines.map((l) => ({ ...l, app: l.app ?? "gear", choice: null })),
});

const appName = (app: ReceiptApp) => getApp(app)?.name ?? app;
const dollars = (cents: number | null) => (cents == null ? "" : (cents / 100).toFixed(2));
const toCents = (text: string) => {
	const n = Number(text.replace(/[^0-9.]/g, ""));
	return text.trim() && Number.isFinite(n) ? Math.round(n * 100) : null;
};

export function CaptureDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90svh] gap-0 overflow-y-auto p-0 sm:max-w-2xl" data-testid="capture-dialog">
				{open && <Capture close={() => onOpenChange(false)} />}
			</DialogContent>
		</Dialog>
	);
}

function Capture({ close }: { close: () => void }) {
	const router = useRouter();
	const input = useRef<HTMLInputElement>(null);
	const [draft, setDraft] = useState<Draft | null>(() => readDraft());
	const [reading, setReading] = useState(false);
	const [unknown, setUnknown] = useState(false);

	const update = (next: Draft | null) => {
		setDraft(next);
		saveDraft(next);
	};

	async function onFile(e: ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		setReading(true);
		setUnknown(false);
		try {
			const imageKey = await uploadImageFile(file);
			const result = await api.post<CaptureResult>("/api/capture/scan", { imageKey });
			if (result.kind === "product") {
				close();
				handOff(router, { app: result.app, imageKey: result.imageKey, fields: result.fields });
			} else if (result.kind === "receipt") {
				if (!result.receipt.lines.length) toast.message("No items read on that receipt. Add them by hand.");
				update(draftOf(result.receipt));
			} else setUnknown(true);
		} catch {
			toast.error("Couldn't read that photo");
		} finally {
			setReading(false);
		}
	}

	if (draft) return <ReceiptReview draft={draft} onChange={update} close={close} />;

	return (
		<div className="flex flex-col gap-5 p-6">
			<DialogHeader>
				<DialogTitle>Add from photo</DialogTitle>
				<DialogDescription>
					A photo of one thing opens its app&apos;s add dialog, filled in. A receipt lists what was bought, to add to its order.
				</DialogDescription>
			</DialogHeader>
			<input ref={input} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} data-testid="capture-input" />
			<Button size="lg" onClick={() => input.current?.click()} loading={reading}>
				<Camera />
				{reading ? "Reading the photo…" : "Choose a photo"}
			</Button>
			{unknown && (
				<p className="text-meta text-muted-foreground" data-testid="capture-unknown">
					Couldn&apos;t tell what that is. Try a closer photo, or add it from its app.
				</p>
			)}
		</div>
	);
}

function useCandidates() {
	const unit = useVolumeUnit();
	const { data: items } = useQuery(orderableItemsQueryOptions);
	const { data: supplies } = useQuery(suppliesQueryOptions);
	return useMemo(() => {
		const out: Candidate[] = (items ?? []).map((i: OrderableItem) => {
			const tile = lineTile(i, unit);
			return {
				key: `${i.app}:${i.item.id}`,
				name: tile.label ?? tile.title,
				where: getApp(i.app)?.name ?? i.app,
				target: { app: i.app, itemId: i.item.id },
			};
		});
		for (const product of supplies ?? ([] as SupplyProduct[])) {
			const productName = generateBathroomName(product);
			for (const variant of product.variants) {
				const size = variantName(variant, unit);
				out.push({
					key: `supply:${variant.id}`,
					name: product.variants.length > 1 || size.volume ? `${productName}, ${[size.label, size.volume].filter(Boolean).join(" ")}` : productName,
					where: "Supplies",
					target: { app: "supply", variantId: variant.id },
				});
			}
		}
		return { list: out, loading: !items || !supplies };
	}, [items, supplies, unit]);
}

function ReceiptReview({ draft, onChange, close }: { draft: Draft; onChange: (draft: Draft | null) => void; close: () => void }) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const { list, loading } = useCandidates();
	const [pending, setPending] = useState(false);

	// Each line's best matches; an unchosen line takes the best one when it's close.
	const ranked = useMemo(
		() =>
			draft.lines.map((line) =>
				list
					.map((c) => ({ c, score: matchScore(line.name, c.name) }))
					.filter((x) => x.score > 0)
					.sort((a, b) => b.score - a.score)
					.slice(0, 6),
			),
		[draft.lines, list],
	);
	const choiceOf = (i: number): Choice => draft.lines[i].choice ?? (ranked[i][0]?.score >= 0.6 ? ranked[i][0].c.key : "new");
	const byKey = useMemo(() => new Map(list.map((c) => [c.key, c])), [list]);
	const setLine = (i: number, patch: Partial<DraftLine>) => onChange({ ...draft, lines: draft.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });

	const matched = draft.lines.flatMap((line, i) => {
		const c = byKey.get(choiceOf(i));
		return c ? [{ line, c }] : [];
	});
	const newCount = draft.lines.filter((_, i) => choiceOf(i) === "new").length;

	function addNew(i: number) {
		const line = draft.lines[i];
		// The receipt waits here while the item is added; "Add from photo" picks it back up.
		onChange({ ...draft, lines: draft.lines.map((l, j) => (j === i ? { ...l, choice: null } : l)) });
		close();
		handOff(router, { app: line.app, imageKey: null, fields: { name: line.name } });
	}

	async function confirm() {
		if (!draft.store.trim()) {
			toast.error("Which store is it from?");
			return;
		}
		setPending(true);
		try {
			const body: ConfirmReceiptInput = {
				retailer: draft.store.trim(),
				orderNumber: draft.orderNumber.trim() || null,
				orderedAt: draft.date ? new Date(`${draft.date}T12:00:00Z`) : null,
				lines: matched.map(({ line, c }) => ({
					target: c.target,
					quantity: line.quantity,
					unitPriceCents: line.unitPriceCents,
					listPriceCents: line.listPriceCents,
				})),
			};
			const res = await api.post<{ count: number; key: string | null }>("/api/capture/receipt", body);
			onChange(null);
			await queryClient.invalidateQueries();
			toast.success(`Added ${res.count} ${res.count === 1 ? "line" : "lines"} to the order`);
			close();
			if (res.key) router.push(orderHref(res.key));
		} catch (error) {
			toast.error(error instanceof ApiError ? error.message : "Couldn't add the order");
		} finally {
			setPending(false);
		}
	}

	return (
		<div className="flex flex-col" data-testid="receipt-review">
			<DialogHeader className="gap-1 p-6 pb-4">
				<DialogTitle className="flex items-center gap-2">
					<ReceiptIcon className="text-brand size-5" />
					Review the receipt
				</DialogTitle>
				<DialogDescription>Match each line to its item. Lines left as new can be added first; the receipt waits for you.</DialogDescription>
			</DialogHeader>
			<div className="grid grid-cols-1 gap-3 px-6 sm:grid-cols-3">
				<Field label="Store">
					<Input value={draft.store} onChange={(e) => onChange({ ...draft, store: e.target.value })} aria-label="Store" data-testid="receipt-store" />
				</Field>
				<Field label="Order number">
					<Input value={draft.orderNumber} onChange={(e) => onChange({ ...draft, orderNumber: e.target.value })} aria-label="Order number" />
				</Field>
				<Field label="Date">
					<Input type="date" value={draft.date} onChange={(e) => onChange({ ...draft, date: e.target.value })} aria-label="Date" />
				</Field>
			</div>
			<ul className="flex flex-col gap-2 px-6 py-4" aria-busy={loading}>
				{draft.lines.length === 0 && <li className="text-meta text-muted-foreground">No items were read on this receipt.</li>}
				{draft.lines.map((line, i) => {
					const choice = choiceOf(i);
					return (
						<li key={i} className="raised flex flex-col gap-2 rounded-xl p-3" data-testid="receipt-line" data-name={line.name} data-choice={choice}>
							<div className="flex items-baseline gap-2">
								<span className="min-w-0 flex-1 truncate font-medium">{line.name}</span>
								<Input
									type="number"
									min={1}
									value={line.quantity}
									onChange={(e) => setLine(i, { quantity: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
									aria-label={`Quantity of ${line.name}`}
									className="h-8 w-16"
								/>
								<Input
									inputMode="decimal"
									defaultValue={dollars(line.unitPriceCents)}
									onBlur={(e) => setLine(i, { unitPriceCents: toCents(e.target.value) })}
									aria-label={`Price of ${line.name}`}
									placeholder="Price"
									className="h-8 w-24"
								/>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<Select value={choice} onValueChange={(next) => setLine(i, { choice: (next as Choice | null) ?? "new" })}>
									<SelectTrigger className="min-w-0 flex-1 basis-full sm:basis-0" aria-label={`Item for ${line.name}`}>
										<SelectValue>{choice === "new" ? "A new item" : choice === "skip" ? "Leave it out" : (byKey.get(choice)?.name ?? "…")}</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{ranked[i].map(({ c }) => (
											<SelectItem key={c.key} value={c.key}>
												{c.name} <span className="text-muted-foreground">· {c.where}</span>
											</SelectItem>
										))}
										<SelectItem value="new">A new item</SelectItem>
										<SelectItem value="skip">Leave it out</SelectItem>
									</SelectContent>
								</Select>
								{choice === "new" && (
									<>
										<Select value={line.app} onValueChange={(next) => setLine(i, { app: (next as ReceiptApp | null) ?? line.app })}>
											<SelectTrigger className="w-36" aria-label={`App for ${line.name}`}>
												<SelectValue>{appName(line.app)}</SelectValue>
											</SelectTrigger>
											<SelectContent>
												{RECEIPT_APPS.map((app) => (
													<SelectItem key={app} value={app}>
														{appName(app)}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
										<Button variant="outline" size="sm" onClick={() => addNew(i)} data-testid="receipt-add-new">
											<Plus />
											Add it
										</Button>
									</>
								)}
							</div>
						</li>
					);
				})}
			</ul>
			<div className="border-border bg-background/90 sticky bottom-0 flex items-center justify-between gap-2 border-t p-4 backdrop-blur">
				<Button variant="ghost" onClick={() => onChange(null)}>
					Discard
				</Button>
				<div className="flex items-center gap-3">
					{newCount > 0 && <span className="text-meta text-muted-foreground max-sm:hidden">{newCount} new, not added</span>}
					<Button variant="brand" disabled={matched.length === 0} loading={pending} onClick={confirm} data-testid="receipt-confirm">
						Add {matched.length} to the order
					</Button>
				</div>
			</div>
		</div>
	);
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<label className="flex flex-col gap-1">
			<span className="text-meta text-muted-foreground">{label}</span>
			{children}
		</label>
	);
}
