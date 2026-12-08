"use client";

import { Ruler } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SizeSystem } from "@/generated/prisma/enums";
import { INSEAM_SIZES, LETTER_SIZES, SHOE_SIZES, SIZE_SYSTEM_LABEL, WAIST_SIZES, formatWaistInseam, parseWaistInseam, sizeSystemOf } from "@/lib/sizes";
import { cn } from "@/lib/utils";

const NONE = "__none";

/**
 * Picks a size: a scale (from the piece's type, switchable for the piece that
 * breaks its type's rule, like waist-sized shorts) and a size on it. Emits the
 * canonical stored string; the scale is read back from that string.
 */
export function SizePicker({
	typeSystem,
	value,
	onValueChange,
	disabled,
	className,
}: {
	/** The piece's type's usual scale. */
	typeSystem: SizeSystem;
	value: string | null;
	onValueChange: (size: string | null) => void;
	disabled?: boolean;
	className?: string;
}) {
	const read = sizeSystemOf(value, typeSystem);
	const [system, setSystem] = useState(read);
	// Follow the stored size and the type: a new type (or a size set elsewhere) re-reads the scale.
	const [synced, setSynced] = useState({ read, typeSystem });
	if (synced.read !== read || synced.typeSystem !== typeSystem) {
		setSynced({ read, typeSystem });
		setSystem(value ? read : typeSystem);
	}

	return (
		<div className={cn("flex min-w-0 items-center gap-1.5", className)}>
			<DropdownMenu>
				<DropdownMenuTrigger
					render={<Button type="button" variant="ghost" size="icon-sm" disabled={disabled} />}
					aria-label={`Sized by ${SIZE_SYSTEM_LABEL[system]}. Change`}
					title={`Sized by ${SIZE_SYSTEM_LABEL[system]}`}
				>
					<Ruler />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="start">
					<DropdownMenuGroup>
						<DropdownMenuLabel>Sized by</DropdownMenuLabel>
						<DropdownMenuRadioGroup
							value={system}
							onValueChange={(next) => {
								setSystem(next as SizeSystem);
								onValueChange(null);
							}}
						>
							{Object.values(SizeSystem).map((option) => (
								<DropdownMenuRadioItem key={option} value={option}>
									{SIZE_SYSTEM_LABEL[option]}
								</DropdownMenuRadioItem>
							))}
						</DropdownMenuRadioGroup>
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>
			<ScaleInputs system={system} value={value} onValueChange={onValueChange} disabled={disabled} />
		</div>
	);
}

/** The size on one scale: letters, waist × inseam, waist, US shoe, or nothing for one size. */
function ScaleInputs({
	system,
	value,
	onValueChange,
	disabled,
}: {
	system: SizeSystem;
	value: string | null;
	onValueChange: (size: string | null) => void;
	disabled?: boolean;
}) {
	if (system === SizeSystem.OneSize) {
		return <p className="text-label text-muted-foreground flex h-8 items-center">One size</p>;
	}
	if (system === SizeSystem.WaistInseam) {
		const [waist, inseam] = parseWaistInseam(value);
		return (
			<div className="flex min-w-0 flex-1 items-center gap-1.5">
				<ScaleSelect
					label="Waist"
					placeholder="Waist"
					options={WAIST_SIZES}
					value={waist}
					disabled={disabled}
					onValueChange={(w) => onValueChange(formatWaistInseam(w, inseam))}
				/>
				<span aria-hidden className="text-muted-foreground">
					×
				</span>
				<ScaleSelect
					label="Inseam"
					placeholder="Inseam"
					options={INSEAM_SIZES}
					value={inseam}
					disabled={disabled || !waist}
					onValueChange={(i) => onValueChange(formatWaistInseam(waist, i))}
				/>
			</div>
		);
	}
	const options = system === SizeSystem.Shoe ? SHOE_SIZES : system === SizeSystem.Waist ? WAIST_SIZES : LETTER_SIZES;
	return (
		<ScaleSelect
			label="Size"
			placeholder="Pick a size"
			options={options}
			value={value}
			disabled={disabled}
			onValueChange={onValueChange}
			prefix={system === SizeSystem.Shoe ? "US " : undefined}
		/>
	);
}

/** One scale as a Select, with a way back to no size. Keeps an off-scale value as its own option. */
function ScaleSelect({
	label,
	placeholder,
	options,
	value,
	onValueChange,
	disabled,
	className,
	prefix = "",
}: {
	label: string;
	placeholder: string;
	options: readonly string[];
	value: string | null;
	onValueChange: (value: string | null) => void;
	disabled?: boolean;
	className?: string;
	prefix?: string;
}) {
	const all = value && !options.includes(value) ? [value, ...options] : options;
	return (
		<Select value={value ?? null} onValueChange={(v) => onValueChange(!v || v === NONE ? null : (v as string))} disabled={disabled}>
			<SelectTrigger aria-label={label} className={cn("min-w-[4.25rem] flex-1", className)}>
				<SelectValue placeholder={placeholder}>{(v: string | null) => (v ? `${prefix}${v}` : placeholder)}</SelectValue>
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={NONE}>Not set</SelectItem>
				{all.map((option) => (
					<SelectItem key={option} value={option}>
						{prefix}
						{option}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
