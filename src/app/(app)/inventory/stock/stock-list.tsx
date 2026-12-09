"use client";

import { PackagePlus } from "lucide-react";
import Link from "next/link";
import { Fragment, useState } from "react";

import { HeaderMeta } from "@/components/app-shell/header-slots";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/segmented";
import { useVolumeUnit } from "@/components/volume-unit";
import { bathroomTileContent } from "@/lib/bathroom-tile";
import { generateBathroomName } from "@/lib/generate-bathroom-name";
import { usePlacePaths } from "@/lib/places";
import { cn } from "@/lib/utils";

import type { BathroomProductWithVariants, BathroomVariantWithStock } from "@/app/(app)/bathroom/_data/api";
import { ShelfEmpty, levelText, shelfLevel, stockLevel, variantName, type StockLevel } from "@/app/(app)/bathroom/_components/stock-ui";

import { AddInBathroom } from "../_components/add-in-bathroom";
import { BuyUnits } from "../_components/buy-units";
import { usePlaceCounts } from "../_components/unit-places";
import { supplyDetail } from "../board-model";
import { Thumb } from "../place-row";

type Show = "all" | "restock";

interface Section {
	key: string;
	level: StockLevel;
	title: string;
}

/** What a place filter shows: everywhere, or one top-level place and its spots. */
const EVERYWHERE = "";

/**
 * What to buy. Every consumable size, the ones that are out first, then the ones
 * running low, with where each one is (every place named, Home too) and Buy.
 * Pick a place to see it from there: what's out everywhere apart from what's only
 * run out there (and could come over from another place), then what's low there.
 * Using them up happens on the board, under the place that holds them; each
 * place here links there.
 */
export function StockList({ products }: { products: BathroomProductWithVariants[] }) {
	const paths = usePlacePaths() ?? [];
	const [placeId, setPlaceId] = useState(EVERYWHERE);
	const [show, setShow] = useState<Show>("all");

	if (products.length === 0) return <ShelfEmpty nature="Consumable" title="No consumables yet" action={<AddInBathroom />} />;

	const scope = placeId ? new Set(paths.filter((p) => p.chain.includes(placeId)).map((p) => p.id)) : null;
	const placeName = paths.find((p) => p.id === placeId)?.name ?? "";
	const inScope = (v: BathroomVariantWithStock) => Object.entries(v.stock.byPlace).filter(([id]) => scope?.has(id));
	/** On the shelf at the chosen place: open and stored, the product's refills there too. */
	const levelHere = (product: BathroomProductWithVariants, variant: BathroomVariantWithStock) => {
		const refills = product.variants.filter((v) => v.isRefill).reduce((n, v) => n + inScope(v).reduce((m, [, s]) => m + s.inStock, 0), 0);
		return stockLevel(inScope(variant).reduce((n, [, s]) => n + s.inStock + s.open, 0) + refills);
	};
	/** Kept at the chosen place, or used up there with none left. */
	const keptHere = (v: BathroomVariantWithStock) => inScope(v).length > 0 || v.stock.ranOutAt.some((id) => scope?.has(id));

	// A refill shares its bottle's level: it's bought for the bottle.
	const lines = products.flatMap((product) => {
		const bottle = product.variants.find((v) => !v.isRefill);
		return product.variants.flatMap((variant) => {
			const levelOf = (v: BathroomVariantWithStock) => (scope ? levelHere(product, v) : (shelfLevel(product, v) ?? "out"));
			const target = variant.isRefill ? bottle : variant;
			if (scope && !(keptHere(variant) || (variant.isRefill && bottle && keptHere(bottle)))) return [];
			const level = target ? levelOf(target) : "out";
			// From a place, "out" splits: none anywhere, or none here but some elsewhere.
			const everywhere = target ? shelfLevel(product, target) === "out" : true;
			const section = level === "out" && scope && !everywhere ? "out-here" : level;
			return [{ product, variant, level, section }];
		});
	});

	const sections: Section[] = scope
		? [
				{ key: "out", level: "out", title: "Out everywhere" },
				{ key: "out-here", level: "out", title: `Out at ${placeName}` },
				{ key: "low", level: "low", title: `Running low at ${placeName}` },
				{ key: "in", level: "in", title: `Stocked at ${placeName}` },
			]
		: [
				{ key: "out", level: "out", title: "Out" },
				{ key: "low", level: "low", title: "Running low" },
				{ key: "in", level: "in", title: "Stocked" },
			];
	const count = (level: StockLevel) => lines.filter((l) => l.level === level && !l.variant.isRefill).length;
	// Places that hold consumables, top-level ones only: a spot is part of its place.
	const tops = paths.filter(
		(p) =>
			p.depth === 0 &&
			products.some((pr) =>
				pr.variants.some(
					(v) =>
						Object.keys(v.stock.byPlace).some((id) => paths.find((x) => x.id === id)?.topId === p.id) ||
						v.stock.ranOutAt.some((id) => paths.find((x) => x.id === id)?.topId === p.id),
				),
			),
	);
	const shown = sections.filter((s) => show === "all" || s.level !== "in");

	return (
		<>
			{(count("out") > 0 || count("low") > 0) && (
				<HeaderMeta>{[count("out") && `${count("out")} out`, count("low") && `${count("low")} running low`].filter(Boolean).join(" · ")}</HeaderMeta>
			)}
			<div className="mb-5 flex flex-wrap items-center gap-2">
				{tops.length > 0 && (
					<Segmented
						label="Place"
						value={placeId}
						onValueChange={setPlaceId}
						options={[{ value: EVERYWHERE, label: "Everywhere" }, ...tops.map((p) => ({ value: p.id, label: p.name }))]}
					/>
				)}
				<Segmented<Show>
					label="Show"
					value={show}
					onValueChange={setShow}
					options={[
						{ value: "all", label: "All" },
						{ value: "restock", label: "Needs restock" },
					]}
				/>
			</div>
			<div className="flex flex-col gap-7 pb-16">
				{shown.map(({ key, level, title }) => {
					const here = lines.filter((l) => l.section === key);
					if (here.length === 0) return null;
					const id = `stock-${key}`;
					return (
						<section key={key} aria-labelledby={id} data-testid={`stock-${key}`}>
							<div className="mb-2 flex min-h-7 items-center gap-2 px-1">
								<h2 id={id} className={cn("text-heading", level !== "in" && levelText(level))}>
									{title}
								</h2>
								<span className="text-meta text-muted-foreground tabular-nums">{here.length}</span>
							</div>
							<ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] gap-2">
								{here.map(({ product, variant, level }, i) => (
									<StockLine key={variant.id} product={product} variant={variant} level={level} placeId={placeId || null} index={i} />
								))}
							</ul>
						</section>
					);
				})}
				{shown.every(({ key }) => !lines.some((l) => l.section === key)) && (
					<p className="text-meta text-muted-foreground px-1">{show === "restock" ? "Nothing needs restocking here." : "No consumables kept here."}</p>
				)}
			</div>
		</>
	);
}

function StockLine({
	product,
	variant,
	level,
	placeId,
	index,
}: {
	product: BathroomProductWithVariants;
	variant: BathroomVariantWithStock;
	level: StockLevel;
	/** The place the list is filtered to: Buy defaults there. */
	placeId: string | null;
	index: number;
}) {
	const volumeUnit = useVolumeUnit();
	const { label, volume } = variantName(variant, product.sizeUnit ?? volumeUnit);
	const places = usePlaceCounts(variant);
	const content = bathroomTileContent(product);
	const title = product.line || product.name;
	const detail = supplyDetail(product, label, volume);

	return (
		<li
			data-testid="stock-line"
			style={{ animationDelay: `${Math.min(index, 18) * 14}ms` }}
			className="raised animate-rise flex min-h-14 min-w-0 items-center gap-2.5 rounded-xl py-2 pr-2 pl-2.5"
		>
			<Thumb content={content} />
			<div className="flex min-w-0 flex-1 flex-col">
				<p className="text-label truncate font-semibold" title={content.label}>
					{title}
					{detail && <span className="text-muted-foreground font-normal"> · {detail}</span>}
				</p>
				<p className="text-meta text-muted-foreground flex flex-wrap gap-x-1 tabular-nums">
					{places.length === 0 ? (
						<span>{shelfLevel(product, variant) === "out" || variant.isRefill ? "None anywhere" : "None on hand"}</span>
					) : (
						places.map((place, i) => (
							<Fragment key={place.key}>
								{i > 0 && <span aria-hidden>·</span>}
								<PlaceCount place={place} refill={variant.isRefill} />
							</Fragment>
						))
					)}
				</p>
			</div>
			<BuyUnits
				variant={variant}
				name={[generateBathroomName(product), detail].filter(Boolean).join(" · ")}
				placeId={placeId ?? undefined}
				trigger={<Button size="sm" variant={level === "out" ? "default" : "outline"} aria-label={`Buy ${title}${detail ? ` · ${detail}` : ""}`} />}
			>
				<PackagePlus />
				Buy
			</BuyUnits>
		</li>
	);
}

/** "Dorm 1 in use, 2 stored", the place linking to it on the board. */
function PlaceCount({ place, refill }: { place: ReturnType<typeof usePlaceCounts>[number]; refill: boolean }) {
	const { open, inStock, inUse } = place.stock;
	const parts = [!refill && open > 0 && `${open} in use`, inStock > 0 && `${inStock} stored`, inUse > 0 && `${inUse} on a trip`].filter(Boolean).join(", ");
	const name = place.key ? (
		<Link href={`/inventory?place=${place.key}`} className="text-foreground font-medium hover:underline">
			{place.name}
		</Link>
	) : (
		<span className="text-foreground font-medium">{place.name}</span>
	);
	return (
		<span className="whitespace-nowrap">
			{name} {parts}
		</span>
	);
}
