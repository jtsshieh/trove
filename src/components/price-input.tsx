"use client";

import { useState } from "react";

import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { cn } from "@/lib/utils";

/** A dollar amount typed freely ("29", "29.5"), stored as whole cents. */
export function PriceInput({
	cents,
	onChange,
	label,
	placeholder = "0.00",
	disabled,
	className,
}: {
	cents: number | null;
	onChange: (cents: number | null) => void;
	label: string;
	placeholder?: string;
	disabled?: boolean;
	className?: string;
}) {
	const shown = cents == null ? "" : (cents / 100).toFixed(2);
	const [draft, setDraft] = useState(shown);
	const [synced, setSynced] = useState(cents);
	if (synced !== cents) {
		setSynced(cents);
		setDraft(shown);
	}
	return (
		<InputGroup className={cn("w-32", className)}>
			<InputGroupAddon>
				<InputGroupText>$</InputGroupText>
			</InputGroupAddon>
			<InputGroupInput
				aria-label={label}
				inputMode="decimal"
				placeholder={placeholder}
				disabled={disabled}
				value={draft}
				onChange={(e) => {
					setDraft(e.target.value);
					const v = e.target.value.replace(/[$,\s]/g, "");
					if (!v) onChange(null);
					else if (/^\d+(\.\d{0,2})?$/.test(v)) {
						const next = Math.round(Number(v) * 100);
						setSynced(next);
						onChange(next);
					}
				}}
				onBlur={() => setDraft(cents == null ? "" : (cents / 100).toFixed(2))}
			/>
		</InputGroup>
	);
}
