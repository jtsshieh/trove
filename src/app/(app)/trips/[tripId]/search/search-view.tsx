"use client";

import { Backpack, TShirt } from "@phosphor-icons/react";
import { format } from "date-fns";
import fuzzysort, { type Result as FuzzyResult } from "fuzzysort";
import { Box, ChevronLeft, ChevronRight, Luggage, Search } from "lucide-react";
import React, { type ReactNode, useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn, focusOnMount } from "@/lib/utils";

import type { SearchResult } from "./types";

const ICONS: Record<SearchResult["type"], ReactNode> = {
	clothing: <TShirt weight="bold" />,
	essential: <Backpack weight="bold" />,
	container: <Box />,
	luggage: <Luggage />,
};

const TYPE_LABEL: Record<SearchResult["type"], string> = {
	clothing: "Clothing",
	essential: "Essential",
	container: "Container",
	luggage: "Suitcase",
};

const scoreMultiplier: Record<SearchResult["type"], number> = {
	luggage: 1.2,
	container: 1.1,
	clothing: 1,
	essential: 1,
};

const mark = (m: string, i: number) => (
	<mark key={i} className="text-brand-ink bg-transparent font-semibold">
		{m}
	</mark>
);

/** A fuzzysort key result, highlighted when it's what matched, else the plain value. */
function hl(r: FuzzyResult | undefined, fallback: string | undefined): ReactNode {
	if (r && r.score > 0.3) return r.highlight(mark);
	return fallback;
}

/** "Carry-on › Packing cube", or whichever half exists. */
function where(container?: ReactNode, luggage?: ReactNode): ReactNode {
	if (container && luggage) {
		return (
			<>
				{luggage} › {container}
			</>
		);
	}
	return container ?? luggage ?? "Not in a bag yet";
}

export function SearchView({ searchResults }: { searchResults: SearchResult[] }) {
	const [searchInput, setSearchInput] = useState("");
	const [search, setSearch] = useState("");
	const [, startTransition] = useTransition();

	const results = useMemo(
		() =>
			fuzzysort.go(search, searchResults, {
				threshold: 0.3,
				limit: 0,
				keys: ["name", "container", "luggage", "type", (obj) => obj.otherMatchers.join()],
				scoreFn: (r) => r.score * scoreMultiplier[r.obj.type],
			}),
		[search, searchResults],
	);
	const [selected, setSelected] = useState<SearchResult | null>(null);
	const [active, setActive] = useState(0);

	// Highlight the top hit whenever the result set changes.
	const [seen, setSeen] = useState(results);
	if (seen !== results) {
		setSeen(results);
		setActive(0);
	}

	function onKeyDown(e: React.KeyboardEvent) {
		if (selected) return;
		if (e.key === "ArrowDown") {
			e.preventDefault();
			setActive((i) => Math.min(i + 1, results.length - 1));
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setActive((i) => Math.max(i - 1, 0));
		} else if (e.key === "Enter" && results[active]) {
			e.preventDefault();
			setSelected(results[active].obj);
		}
	}

	return (
		<div className="card-surface animate-rise mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col overflow-hidden rounded-2xl">
			<label className="flex items-center gap-3 px-4 py-3.5">
				<Search className="text-brand size-5 shrink-0" />
				<input
					ref={focusOnMount}
					value={searchInput}
					onKeyDown={onKeyDown}
					onChange={(e) => {
						setSearchInput(e.target.value);
						setSelected(null);
						startTransition(() => setSearch(e.target.value));
					}}
					placeholder="Find something you packed…"
					aria-label="Search this trip"
					className="text-heading placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent font-normal outline-none"
				/>
			</label>
			<div className="border-border flex min-h-0 flex-1 flex-col border-t">
				{selected ? (
					<Detail item={selected} onBack={() => setSelected(null)} />
				) : results.length > 0 ? (
					<ul className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2" role="listbox" aria-label="Results">
						{results.map((result, i) => (
							<li key={result.obj.id} role="option" aria-selected={i === active}>
								<button
									type="button"
									onMouseEnter={() => setActive(i)}
									onClick={() => setSelected(result.obj)}
									className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left outline-none", i === active && "bg-accent")}
								>
									<span className="app-glyph text-brand flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4">
										{ICONS[result.obj.type]}
									</span>
									<span className="flex min-w-0 flex-1 flex-col">
										<span className="text-body truncate">{hl(result[0], result.obj.name)}</span>
										<span className="text-meta text-muted-foreground truncate">
											{result.obj.type === "luggage" ? TYPE_LABEL.luggage : where(hl(result[1], result.obj.container), hl(result[2], result.obj.luggage))}
										</span>
									</span>
									<ChevronRight className={cn("text-muted-foreground size-4 shrink-0", i !== active && "opacity-0")} />
								</button>
							</li>
						))}
					</ul>
				) : (
					<div className="flex flex-1 flex-col items-center justify-center gap-1 p-10 text-center">
						<p className="text-heading">Nothing matches</p>
						<p className="text-meta text-muted-foreground">Try part of a name, a bag, or a date.</p>
					</div>
				)}
			</div>
		</div>
	);
}

function Row({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-4 py-2">
			<dt className="text-meta text-muted-foreground">{label}</dt>
			<dd className="text-body text-right">{children}</dd>
		</div>
	);
}

function Detail({ item, onBack }: { item: SearchResult; onBack: () => void }) {
	const placed = item.type !== "luggage";
	return (
		<div className="animate-rise flex flex-col gap-4 overflow-y-auto p-4 [animation-duration:200ms]">
			<Button variant="ghost" size="sm" onClick={onBack} className="self-start">
				<ChevronLeft /> Results
			</Button>
			<div className="flex items-center gap-3">
				<span className="app-glyph text-brand flex size-12 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5">{ICONS[item.type]}</span>
				<div className="min-w-0">
					<p className="text-title truncate">{item.name}</p>
					<p className="text-meta text-muted-foreground">{TYPE_LABEL[item.type]}</p>
				</div>
			</div>
			{placed && (
				<dl className="recessed divide-border flex flex-col divide-y rounded-xl px-3">
					<Row label="Suitcase">{item.luggage ?? <span className="text-muted-foreground">None</span>}</Row>
					{item.type !== "container" && <Row label="Container">{item.container ?? <span className="text-muted-foreground">None</span>}</Row>}
					{item.clothingDay && <Row label="Day">{format(item.clothingDay, "EEE, MMM d")}</Row>}
					{item.essentialKind && <Row label="Kind">{item.essentialKind}</Row>}
					{item.containerType && <Row label="Holds">{item.containerType}</Row>}
				</dl>
			)}
			{item.type === "container" && <Contents title="Inside" empty="Nothing inside" items={item.provisionNames ?? []} />}
			{item.type === "luggage" &&
				(item.containers && Object.keys(item.containers).length > 0 ? (
					Object.entries(item.containers).map(([name, inside]) => <Contents key={name} title={name} empty="Empty" items={inside} />)
				) : (
					<p className="text-meta text-muted-foreground">No containers inside</p>
				))}
		</div>
	);
}

function Contents({ title, empty, items }: { title: string; empty: string; items: string[] }) {
	return (
		<section className="flex flex-col gap-1.5">
			<h3 className="text-eyebrow text-muted-foreground">{title}</h3>
			{items.length > 0 ? (
				<ul className="flex flex-wrap gap-1.5">
					{items.map((name, i) => (
						<li key={i} className="bg-brand/[0.06] text-label rounded-full px-2.5 py-0.5">
							{name}
						</li>
					))}
				</ul>
			) : (
				<p className="text-meta text-muted-foreground">{empty}</p>
			)}
		</section>
	);
}
