"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** A small number input (net weight in grams, pieces in a pack), committed on blur. */
export function NumberField({
	label,
	value,
	disabled,
	integer,
	onCommit,
}: {
	label: string;
	value: number | null;
	disabled: boolean;
	integer?: boolean;
	onCommit: (n: number | null) => void;
}) {
	const [raw, setRaw] = useState(value == null ? "" : String(value));
	const [shown, setShown] = useState(value);
	if (shown !== value) {
		setShown(value);
		setRaw(value == null ? "" : String(value));
	}
	const parse = (text: string) => {
		const n = integer ? parseInt(text, 10) : parseFloat(text);
		return Number.isFinite(n) && n > 0 ? n : null;
	};
	return (
		<div className="flex w-24 flex-col gap-1">
			<Label className="text-meta text-muted-foreground">{label}</Label>
			<Input
				type="number"
				min={0}
				step={integer ? 1 : "any"}
				disabled={disabled}
				value={raw}
				onChange={(event) => setRaw(event.target.value)}
				onBlur={() => onCommit(parse(raw))}
			/>
		</div>
	);
}
