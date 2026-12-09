"use client";

import { Archive, ListFilter, MapPin, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useItemPlace, usePlaces, type Placed } from "@/lib/places";
import { cn } from "@/lib/utils";

export interface FilterOption {
	value: string;
	label: string;
	count?: number;
	/** A color chip shown before the label (color filters). */
	swatch?: string;
}

export interface FilterDimension {
	key: string;
	label: string;
	icon?: ReactNode;
	options: FilterOption[];
}

/** Chosen values per dimension key; a missing or empty list means "any". */
export type FilterState = Record<string, string[]>;

/**
 * Within a dimension any chosen value matches (Jeans or Chinos); across
 * dimensions every one must (Jeans and Black).
 */
export function matchesFilters<T>(item: T, state: FilterState, valuesOf: Record<string, (item: T) => string | string[] | null | undefined>) {
	return Object.entries(state).every(([key, chosen]) => {
		if (chosen.length === 0) return true;
		const raw = valuesOf[key]?.(item);
		const values = Array.isArray(raw) ? raw : raw == null ? [] : [raw];
		return values.some((v) => chosen.includes(v));
	});
}

/**
 * A list's filter row: an "Add filter" menu (dimension → values), then one chip
 * per active dimension. Click a chip to change its values; × removes it.
 */
export function FilterMenu({
	dimensions,
	value,
	onValueChange,
	className,
}: {
	dimensions: FilterDimension[];
	value: FilterState;
	onValueChange: (value: FilterState) => void;
	className?: string;
}) {
	const usable = dimensions.filter((d) => d.options.length > 0);
	const active = usable.filter((d) => (value[d.key]?.length ?? 0) > 0);
	const set = (key: string, next: string[]) => onValueChange({ ...value, [key]: next });
	const toggle = (key: string, v: string) => {
		const current = value[key] ?? [];
		set(key, current.includes(v) ? current.filter((x) => x !== v) : [...current, v]);
	};

	if (usable.length === 0) return null;
	return (
		<div className={cn("-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0", className)}>
			<DropdownMenu>
				<DropdownMenuTrigger render={<Button variant="outline" size="sm" className="shrink-0" />}>
					<ListFilter />
					Filter
				</DropdownMenuTrigger>
				<DropdownMenuContent align="start" className="w-44">
					{usable.map((d) => (
						<DropdownMenuSub key={d.key}>
							<DropdownMenuSubTrigger>
								{d.icon}
								{d.label}
								{(value[d.key]?.length ?? 0) > 0 && <span className="text-meta text-brand ml-auto tabular-nums">{value[d.key].length}</span>}
							</DropdownMenuSubTrigger>
							<DropdownMenuSubContent className="max-h-80 min-w-48 overflow-y-auto">
								<OptionItems dimension={d} chosen={value[d.key] ?? []} onToggle={(v) => toggle(d.key, v)} />
							</DropdownMenuSubContent>
						</DropdownMenuSub>
					))}
				</DropdownMenuContent>
			</DropdownMenu>

			{active.map((d) => (
				<FilterChip key={d.key} dimension={d} chosen={value[d.key]} onToggle={(v) => toggle(d.key, v)} onRemove={() => set(d.key, [])} />
			))}

			{active.length > 1 && (
				<button
					type="button"
					onClick={() => onValueChange({})}
					className="text-label text-muted-foreground hover:text-foreground h-7 shrink-0 rounded-full px-2 underline-offset-2 outline-none hover:underline focus-visible:shadow-[var(--focus-ring)]"
				>
					Clear all
				</button>
			)}
		</div>
	);
}

function OptionItems({ dimension, chosen, onToggle }: { dimension: FilterDimension; chosen: string[]; onToggle: (value: string) => void }) {
	return dimension.options.map((o) => (
		<DropdownMenuCheckboxItem key={o.value} checked={chosen.includes(o.value)} onCheckedChange={() => onToggle(o.value)} closeOnClick={false}>
			{o.swatch && <span className="size-3 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)]" style={{ background: o.swatch }} aria-hidden />}
			<span className="truncate">{o.label}</span>
			{o.count !== undefined && <span className="text-meta text-muted-foreground ml-auto pl-3 tabular-nums">{o.count}</span>}
		</DropdownMenuCheckboxItem>
	));
}

/** One active filter: "Type: Jeans, Chinos". Opens its values; × clears it. */
function FilterChip({
	dimension,
	chosen,
	onToggle,
	onRemove,
}: {
	dimension: FilterDimension;
	chosen: string[];
	onToggle: (value: string) => void;
	onRemove: () => void;
}) {
	const labels = chosen.map((v) => dimension.options.find((o) => o.value === v)?.label ?? v);
	const summary = labels.length <= 2 ? labels.join(", ") : `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`;
	return (
		<div data-testid="filter-chip" className="pill text-brand-ink flex h-7 shrink-0 items-center rounded-full">
			<DropdownMenu>
				<DropdownMenuTrigger
					aria-label={`Edit ${dimension.label} filter`}
					className="text-label flex h-full items-center gap-1 rounded-l-full pr-1 pl-3 outline-none focus-visible:shadow-[var(--focus-ring)]"
				>
					<span className="text-brand/70">{dimension.label}:</span>
					<span className="max-w-48 truncate">{summary}</span>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="start" className="max-h-80 min-w-48 overflow-y-auto">
					<OptionItems dimension={dimension} chosen={chosen} onToggle={onToggle} />
				</DropdownMenuContent>
			</DropdownMenu>
			<button
				type="button"
				aria-label={`Remove ${dimension.label} filter`}
				onClick={onRemove}
				className="text-brand/70 hover:text-brand-ink flex h-full items-center rounded-r-full pr-2 pl-0.5 outline-none focus-visible:shadow-[var(--focus-ring)]"
			>
				<X className="size-3.5" />
			</button>
		</div>
	);
}

/** One thing a list can be filtered by: the item's value for it, and how to show that value. */
export interface FilterField<T> {
	key: string;
	label: string;
	icon?: ReactNode;
	value: (item: T) => string | null | undefined;
	/** The option's label (defaults to the value itself). */
	optionLabel?: (value: string) => string;
	/** Option order by value; values not listed sort alphabetically after. */
	order?: readonly string[];
	swatch?: (value: string) => string | undefined;
}

const ARCHIVED = "archived";

/**
 * A list's filters: the given fields plus Place (each of your places, and
 * Archived). Options only list values some item has, with counts. Archived items
 * stay hidden unless Place asks for them. Returns the visible items and the
 * filter row to render above them. A list that doesn't show where things are
 * (Closet: that's Inventory's job) passes `places: false` and gets Archived alone.
 */
export function useItemFilters<T extends Placed>(
	items: readonly T[],
	fields: FilterField<T>[],
	className?: string,
	{ places: byPlaceToo = true }: { places?: boolean } = {},
) {
	const places = usePlaces();
	const placeOf = useItemPlace();
	const [state, setState] = useState<FilterState>({});

	const dimensions = useMemo<FilterDimension[]>(() => {
		const kept = items.filter((i) => !i.archivedAt);
		const tally = (value: (item: T) => string | null | undefined) => {
			const counts = new Map<string, number>();
			for (const item of kept) {
				const v = value(item);
				if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
			}
			return counts;
		};
		const dims: FilterDimension[] = fields.map((f) => {
			const counts = tally(f.value);
			const rank = (v: string) => {
				const i = f.order?.indexOf(v) ?? -1;
				return i === -1 ? Number.MAX_SAFE_INTEGER : i;
			};
			const values = [...counts.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
			return {
				key: f.key,
				label: f.label,
				icon: f.icon,
				options: values.map((v) => ({ value: v, label: f.optionLabel?.(v) ?? v, count: counts.get(v), swatch: f.swatch?.(v) })),
			};
		});
		const archived = items.length - kept.length;
		const archivedOption: FilterOption[] = archived > 0 ? [{ value: ARCHIVED, label: "Archived", count: archived }] : [];
		if (!byPlaceToo) {
			if (archived > 0) dims.push({ key: "place", label: "Archived", icon: <Archive />, options: archivedOption });
			return dims;
		}
		const byPlace = tally((i) => placeOf(i.id));
		const placeOptions: FilterOption[] = [
			...(places ?? []).filter((p) => byPlace.has(p.id)).map((p) => ({ value: p.id, label: p.name, count: byPlace.get(p.id) })),
			...archivedOption,
		];
		// Place is only worth offering once things are in more than one place, or archived.
		if (placeOptions.length > 1) dims.push({ key: "place", label: "Place", icon: <MapPin />, options: placeOptions });
		return dims;
	}, [items, fields, places, placeOf, byPlaceToo]);

	const visible = useMemo(() => {
		const chosenPlaces = state.place ?? [];
		const wantArchived = chosenPlaces.includes(ARCHIVED);
		const realPlaces = chosenPlaces.filter((p) => p !== ARCHIVED);
		const getters = Object.fromEntries(fields.map((f) => [f.key, f.value]));
		const rest = Object.fromEntries(Object.entries(state).filter(([k]) => k !== "place"));
		return items.filter((item) => {
			if (item.archivedAt ? !wantArchived : wantArchived && realPlaces.length === 0) return false;
			if (!item.archivedAt && realPlaces.length > 0 && !realPlaces.includes(placeOf(item.id) ?? "")) return false;
			return matchesFilters(item, rest, getters);
		});
	}, [items, fields, state, placeOf]);

	const control = <FilterMenu dimensions={dimensions} value={state} onValueChange={setState} className={className} />;
	return { visible, control, filters: state, archivedView: (state.place ?? []).includes(ARCHIVED) };
}
