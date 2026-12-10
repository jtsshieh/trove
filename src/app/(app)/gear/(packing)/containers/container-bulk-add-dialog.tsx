"use client";

import { BottleHolds, BottleStyle, ContainerType } from "@/generated/prisma/enums";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { GearBulkAddDialog } from "../_components/gear-bulk-add-dialog";
import { createContainer, scanContainerImage } from "./_data/api";
import { containerKeys } from "./_data/queries";
import { HOLDS_LABELS, STYLE_LABELS } from "./bottle-labels";

interface ContainerDraft {
	name: string;
	type: ContainerType | null;
	quantity: number;
	/** A travel bottle's size and kind; only sent when the type is Bottle. */
	capacityMl: number | null;
	style: BottleStyle | null;
	holds: BottleHolds | null;
}

const TYPES = [ContainerType.Clothes, ContainerType.Essentials, ContainerType.Bottle];

export function ContainerBulkAddDialog() {
	return (
		<GearBulkAddDialog<ContainerDraft>
			noun="container"
			nounPlural="containers"
			triggerTestId="container-bulk-add-trigger"
			dialogTestId="container-bulk-add-dialog"
			invalidateKey={containerKeys.all}
			newDraft={() => ({ name: "", type: null, quantity: 1, capacityMl: null, style: null, holds: null })}
			isReady={(d) => !!d.name.trim() && !!d.type}
			createItem={(d, imageKey) =>
				createContainer({
					name: d.name.trim(),
					type: d.type!,
					quantity: d.quantity,
					...(d.type === ContainerType.Bottle && { capacityMl: d.capacityMl, style: d.style, holds: d.holds }),
					images: imageKey ? [{ key: imageKey }] : [],
				})
			}
			scanItem={async (imageKey) => {
				const res = await scanContainerImage(imageKey);
				return { suggestion: res.suggestion as Record<string, unknown> | null };
			}}
			applySuggestion={(d, s) => {
				const type = s?.type;
				return {
					...d,
					name: typeof s?.name === "string" ? s.name : "",
					type: TYPES.includes(type as ContainerType) ? (type as ContainerType) : null,
				};
			}}
			renderFields={({ draft, patch, disabled, idBase }) => (
				<>
					<div className="flex flex-col gap-1 sm:col-span-2">
						<Label htmlFor={`${idBase}-name`} className="text-xs">
							Name
						</Label>
						<Input
							id={`${idBase}-name`}
							value={draft.name}
							disabled={disabled}
							placeholder="Name"
							data-testid="bulk-name"
							onChange={(e) => patch({ name: e.target.value })}
						/>
					</div>
					<div className="flex flex-col gap-1">
						<Label htmlFor={`${idBase}-type`} className="text-xs">
							Type
						</Label>
						<Select value={draft.type ?? null} onValueChange={(v) => patch({ type: (v as ContainerType) ?? null })} disabled={disabled}>
							<SelectTrigger id={`${idBase}-type`} size="sm" data-testid="bulk-type">
								<SelectValue placeholder="Type" />
							</SelectTrigger>
							<SelectContent>
								{TYPES.map((t) => (
									<SelectItem key={t} value={t}>
										{t}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<div className="flex flex-col gap-1">
						<Label htmlFor={`${idBase}-qty`} className="text-xs">
							Quantity
						</Label>
						<Input
							id={`${idBase}-qty`}
							type="number"
							min={1}
							value={draft.quantity}
							disabled={disabled}
							data-testid="bulk-quantity"
							onChange={(e) =>
								patch({
									quantity: e.target.value === "" ? 1 : Math.max(1, Math.trunc(+e.target.value)),
								})
							}
						/>
					</div>
					{draft.type === ContainerType.Bottle && <BottleFields draft={draft} patch={patch} disabled={disabled} idBase={idBase} />}
				</>
			)}
		/>
	);
}

/** A bottle's capacity, style and what it holds, as on the single Add container dialog. */
function BottleFields({
	draft,
	patch,
	disabled,
	idBase,
}: {
	draft: ContainerDraft;
	patch: (patch: Partial<ContainerDraft>) => void;
	disabled: boolean;
	idBase: string;
}) {
	return (
		<>
			<div className="flex flex-col gap-1">
				<Label htmlFor={`${idBase}-capacity`} className="text-xs">
					Capacity (mL)
				</Label>
				<Input
					id={`${idBase}-capacity`}
					type="number"
					inputMode="decimal"
					min={1}
					step="any"
					placeholder="e.g. 89"
					value={draft.capacityMl ?? ""}
					disabled={disabled}
					data-testid="bulk-capacity"
					onChange={(e) => patch({ capacityMl: e.target.value === "" ? null : Math.max(0, +e.target.value) || null })}
				/>
			</div>
			<div className="flex flex-col gap-1">
				<Label htmlFor={`${idBase}-style`} className="text-xs">
					Style
				</Label>
				<Select value={draft.style ?? null} onValueChange={(v) => patch({ style: (v as BottleStyle) ?? null })} disabled={disabled}>
					<SelectTrigger id={`${idBase}-style`} size="sm" aria-label="Style" data-testid="bulk-style">
						<SelectValue placeholder="How it dispenses">{(value: BottleStyle | null) => (value ? STYLE_LABELS[value] : "How it dispenses")}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{Object.values(BottleStyle).map((style) => (
							<SelectItem key={style} value={style}>
								{STYLE_LABELS[style]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<div className="flex flex-col gap-1 sm:col-span-2">
				<Label htmlFor={`${idBase}-holds`} className="text-xs">
					Holds
				</Label>
				<Select value={draft.holds ?? null} onValueChange={(v) => patch({ holds: (v as BottleHolds) ?? null })} disabled={disabled}>
					<SelectTrigger id={`${idBase}-holds`} size="sm" aria-label="Holds" data-testid="bulk-holds">
						<SelectValue placeholder="The thickest it takes">
							{(value: BottleHolds | null) => (value ? HOLDS_LABELS[value] : "The thickest it takes")}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{Object.values(BottleHolds).map((holds) => (
							<SelectItem key={holds} value={holds}>
								{HOLDS_LABELS[holds]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
		</>
	);
}
