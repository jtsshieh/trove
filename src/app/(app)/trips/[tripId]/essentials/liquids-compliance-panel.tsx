import { CircleAlert, CircleCheck } from "lucide-react";

import { liquidGroups, type BagComplianceResult, type ItemResult } from "@/lib/liquids-compliance";
import { formatVolume, QUART_BAG_ML, TSA_CONTAINER_LIMIT_ML } from "@/lib/units";
import { cn } from "@/lib/utils";

import { getCarryOnCompliance } from "../_data/compliance";
import { DecantFixButton } from "./decant-fix-button";

/** "240 mL · 8.1 fl oz": the TSA reads in ounces, the bottles often in milliliters. */
const both = (ml: number) => `${formatVolume(ml, "Milliliters")} · ${formatVolume(ml, "FluidOunces")}`;

/**
 * Carry-on liquids (TSA 3-1-1) for the trip's carry-on bags: each bag's liquids
 * by the container they're packed in, each counted as what goes through
 * security (its travel bottle when decanted, else the product's own size)
 * against the 3.4 oz / 100 mL limit per item, and their total against the one
 * quart bag. What's over says so, with a one-tap decant when a free bottle
 * suits it. Renders nothing unless a carry-on carries a liquid.
 */
export async function LiquidsCompliancePanel({ tripId }: { tripId: string }) {
	const result = await getCarryOnCompliance(tripId);
	if (!result) return null;

	const bags = result.bags.filter((b) => b.result.items.some((i) => i.status !== "exempt"));
	if (bags.length === 0) return null;

	const over = result.status === "over";
	return (
		<section
			data-testid="liquids-compliance"
			data-status={result.status}
			aria-labelledby="liquids-title"
			className={cn(
				"mb-4 rounded-xl border p-4",
				over
					? "border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
					: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
			)}
		>
			<div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-0.5">
				{over ? <CircleAlert className="size-4 shrink-0" /> : <CircleCheck className="size-4 shrink-0" />}
				<h2 id="liquids-title" className="text-sm font-semibold">
					Carry-on liquids (TSA 3-1-1)
				</h2>
				<span className="text-meta opacity-75">3.4 oz / 100 mL each, all in one quart bag</span>
			</div>
			<div className="flex flex-col gap-4">
				{bags.map((b) => (
					<BagSummary key={b.luggageProvisionId} tripId={tripId} name={b.luggageName} result={b.result} />
				))}
			</div>
		</section>
	);
}

/** One carry-on: how full its quart bag is, then its liquids by container, then what's over. */
function BagSummary({ tripId, name, result }: { tripId: string; name: string; result: BagComplianceResult }) {
	const groups = liquidGroups(result.items);
	const used = result.totalCompliantLiquidMl;
	const share = Math.min(1, used / QUART_BAG_ML);
	const unknown = result.items.filter((i) => i.status === "unknownCapacity");
	return (
		<div data-testid="liquids-bag" data-name={name} data-status={result.status} className="flex flex-col gap-2">
			<div className="flex flex-col gap-1">
				<div className="flex flex-wrap items-baseline justify-between gap-x-3">
					<p className="font-medium">
						{name}: {result.status === "over" ? "over the limit" : "compliant"}
					</p>
					<p className="text-meta tabular-nums" data-testid="liquids-quart">
						Quart bag: {both(used)} of {formatVolume(QUART_BAG_ML, "Milliliters")}
						{result.quartBagOver && <span className="font-semibold"> · {formatVolume(used - QUART_BAG_ML, "Milliliters")} over</span>}
					</p>
				</div>
				<div
					role="meter"
					aria-label={`${name}'s quart bag`}
					aria-valuemin={0}
					aria-valuemax={QUART_BAG_ML}
					aria-valuenow={Math.round(used)}
					aria-valuetext={`${Math.round(used)} of ${QUART_BAG_ML} mL`}
					className="h-1.5 overflow-hidden rounded-full bg-current/15"
				>
					<div className={cn("h-full rounded-full", result.quartBagOver ? "bg-red-600" : "bg-current/70")} style={{ width: `${share * 100}%` }} />
				</div>
			</div>

			<div className="flex flex-col gap-2">
				{groups.map((group) => (
					<div key={group.name ?? "loose"} data-testid="liquids-group" data-name={group.name ?? "Loose in the bag"}>
						<p className="text-meta flex justify-between gap-2 font-medium">
							<span>{group.name ?? "Loose in the bag"}</span>
							<span className="tabular-nums" data-testid="liquids-group-total">
								{both(group.totalMl)}
							</span>
						</p>
						<ul className="flex flex-col">
							{group.items.map((item) => (
								<LiquidLine key={item.id} item={item} />
							))}
						</ul>
					</div>
				))}
			</div>

			{result.violations.length > 0 && (
				<div className="flex flex-col gap-0.5 text-sm" data-testid="liquids-violations">
					{result.violations.map((v) => (
						<p key={v} className="text-red-700 dark:text-red-300">
							• {v}
						</p>
					))}
				</div>
			)}
			{unknown.length > 0 && (
				<p className="text-meta opacity-80">
					No size on record for {unknown.map((i) => i.name).join(", ")}: add one in Bathroom to count {unknown.length === 1 ? "it" : "them"}.
				</p>
			)}
			{result.items
				.filter((i) => i.fix)
				.map((i) => (
					<DecantFixButton
						key={i.id}
						tripId={tripId}
						provisionId={i.id}
						bottleId={i.fix!.bottleId}
						bottleName={i.fix!.bottleName}
						capacityMl={i.fix!.capacityMl}
					/>
				))}
		</div>
	);
}

/** One liquid: what it counts as, and whether that passes. */
function LiquidLine({ item }: { item: ItemResult }) {
	const over = item.status === "overContainerLimit";
	return (
		<li className="text-meta flex items-baseline justify-between gap-2 py-0.5" data-testid="liquids-item" data-status={item.status}>
			<span className="min-w-0 truncate">
				{item.name}
				{item.decantedInto && (
					<span className="opacity-75" data-testid="decanted-liquid">
						{" "}
						· in {item.decantedInto}
					</span>
				)}
			</span>
			<span className={cn("shrink-0 tabular-nums", over && "font-semibold text-red-700 dark:text-red-300")}>
				{item.capacityMl == null
					? "Size unknown"
					: over
						? `${both(item.capacityMl)} · ${formatVolume(item.capacityMl - TSA_CONTAINER_LIMIT_ML, "Milliliters")} over`
						: both(item.capacityMl)}
			</span>
		</li>
	);
}
