"use client";

import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Check, Plus, X } from "lucide-react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import type { PickerType } from "@/components/clothing-type-picker";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ClothingCategory } from "@/generated/prisma/enums";
import { ApiError } from "@/lib/api/errors";
import { GLIDE, INSTANT } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { clothingTypesQueryOptions, wardrobeKeys } from "../_data/queries";
import * as api from "./_data/api";

const CATEGORY_LABEL: Record<ClothingCategory, string> = {
	Top: "Tops",
	Bottom: "Bottoms",
	Accessory: "Accessories",
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The closet's clothing types, by category. Your types are solid chips (with how
 * many pieces use them); suggestions from the catalog sit beside them as dashed
 * chips. Tap a suggestion to add it, tap the × on an unused type to drop it; the
 * chip glides between the two.
 */
export function TypesEditor({ catalog }: { catalog: PickerType[] }) {
	const queryClient = useQueryClient();
	const { data } = useSuspenseQuery(clothingTypesQueryOptions);
	const reduce = useReducedMotion();

	// Optimistic copy of the user's types, re-synced whenever the server answers.
	const [mine, setMine] = useState<PickerType[]>(() => data.map((t) => ({ name: t.name, category: t.category })));
	const [synced, setSynced] = useState(data);
	if (synced !== data) {
		setSynced(data);
		setMine(data.map((t) => ({ name: t.name, category: t.category })));
	}
	const usage = useMemo(() => new Map(data.map((t) => [t.name, t.clothes.length])), [data]);

	const suggestions = catalog.filter((c) => !mine.some((m) => same(m.name, c.name)));
	const sync = () => queryClient.invalidateQueries({ queryKey: wardrobeKeys.clothingTypes });

	async function add(type: PickerType) {
		if (mine.some((m) => same(m.name, type.name))) {
			toast.error(`You already have ${type.name}`);
			return false;
		}
		setMine((m) => [...m, type]);
		try {
			await api.createClothingTypes([type]);
			return true;
		} catch (e) {
			setMine((m) => m.filter((t) => t.name !== type.name));
			toast.error(e instanceof ApiError ? e.message : "Could not add type");
			return false;
		} finally {
			void sync();
		}
	}

	async function remove(type: PickerType) {
		setMine((m) => m.filter((t) => t.name !== type.name));
		try {
			await api.deleteClothingType(type.name);
		} catch (e) {
			setMine((m) => [...m, type]);
			toast.error(e instanceof ApiError ? e.message : "Could not remove type");
		} finally {
			void sync();
		}
	}

	return (
		<div className="flex w-full max-w-3xl flex-col gap-7">
			<AddType onAdd={add} />
			<LayoutGroup>
				{Object.values(ClothingCategory).map((category) => {
					const yours = mine.filter((t) => t.category === category).sort((a, b) => a.name.localeCompare(b.name));
					const offered = suggestions.filter((t) => t.category === category);
					return (
						<section key={category} aria-labelledby={`types-${category}`} className="flex flex-col gap-2.5">
							<h2 id={`types-${category}`} className="flex items-center gap-2 text-heading">
								{CATEGORY_LABEL[category]}
								<span className="rounded-full bg-brand-subtle px-1.5 py-px text-meta font-medium text-brand-ink tabular-nums">{yours.length}</span>
							</h2>
							<div className="flex flex-wrap gap-2">
								{yours.map((type) => {
									const pieces = usage.get(type.name) ?? 0;
									return (
										<motion.span
											key={type.name}
											layoutId={`type-${type.name}`}
											layout={!reduce}
											transition={reduce ? INSTANT : GLIDE}
											data-testid="type-chip"
											data-name={type.name}
											className="raised inline-flex h-8 items-center gap-1.5 rounded-full pr-1 pl-2.5 text-label"
										>
											<Check aria-hidden className="size-3.5 text-brand" />
											{type.name}
											{pieces > 0 ? (
												<span
													title={`${pieces} ${pieces === 1 ? "piece uses" : "pieces use"} this type`}
													className="mr-1 rounded-full bg-brand-subtle px-1.5 text-meta font-medium text-brand-ink tabular-nums"
												>
													{pieces}
												</span>
											) : (
												<button
													type="button"
													onClick={() => void remove(type)}
													aria-label={`Remove ${type.name}`}
													className="grid size-6 place-items-center rounded-full text-muted-foreground outline-none transition-colors duration-(--dur-fast) hover:bg-destructive/10 hover:text-destructive focus-visible:shadow-[var(--focus-ring)]"
												>
													<X className="size-3.5" />
												</button>
											)}
										</motion.span>
									);
								})}
								{yours.length === 0 && <span className="text-meta text-muted-foreground">None yet</span>}
							</div>
							{offered.length > 0 && (
								<div className="flex flex-wrap items-center gap-2">
									<span className="mr-1 text-eyebrow text-muted-foreground">Suggested</span>
									{offered.map((type) => (
										<motion.button
											key={type.name}
											type="button"
											layoutId={`type-${type.name}`}
											layout={!reduce}
											transition={reduce ? INSTANT : GLIDE}
											onClick={() => void add(type)}
											aria-label={`Add ${type.name}`}
											className={cn(
												"inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-brand/35 px-2.5 text-label text-muted-foreground outline-none",
												"transition-colors duration-(--dur-fast) hover:border-brand/60 hover:bg-accent hover:text-accent-foreground focus-visible:shadow-[var(--focus-ring)] active:scale-[0.97]",
											)}
										>
											<Plus aria-hidden className="size-3.5" />
											{type.name}
										</motion.button>
									))}
								</div>
							)}
						</section>
					);
				})}
			</LayoutGroup>
		</div>
	);
}

function AddType({ onAdd }: { onAdd: (type: PickerType) => Promise<boolean> }) {
	const [name, setName] = useState("");
	const [category, setCategory] = useState<ClothingCategory>(ClothingCategory.Top);

	async function onSubmit(event: FormEvent) {
		event.preventDefault();
		const trimmed = name.trim();
		if (!trimmed) return;
		if (await onAdd({ name: trimmed, category })) setName("");
	}

	return (
		<form onSubmit={onSubmit} className="flex w-full max-w-xl flex-wrap gap-2">
			<Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a type" aria-label="New type name" className="h-9 min-w-48 flex-1" />
			<div className="flex gap-2">
				<Segmented
					label="Category"
					value={category}
					onValueChange={setCategory}
					className="h-9"
					options={Object.values(ClothingCategory).map((c) => ({ value: c, label: c }))}
				/>
				<Button type="submit" size="lg" disabled={!name.trim()}>
					<Plus /> Add
				</Button>
			</div>
		</form>
	);
}
