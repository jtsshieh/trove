// TSA 3-1-1 carry-on liquids compliance. Only consumable bathroom liquids count;
// appliances, launderables, non-liquid forms, and non-carry-on bags are exempt.
// A liquid decanted into a travel bottle counts as the bottle, not its own
// container. Type-only prisma imports keep this module runtime-pure (easy to unit-test).

import type { BathroomForm, BottleHolds, BottleStyle, ItemNature } from "@/generated/prisma/enums";

import { QUART_BAG_ML, TSA_CONTAINER_LIMIT_ML, formatVolume } from "./units";

const LIQUID_FORMS = new Set<BathroomForm>(["Liquid", "Gel", "Aerosol", "Cream", "Paste"]);

export function isLiquidForm(form: BathroomForm | null | undefined): boolean {
	return form != null && LIQUID_FORMS.has(form);
}

/** A consumable liquid can go in a travel bottle; nothing else can. */
export function canDecant(nature: ItemNature, form: BathroomForm | null | undefined): boolean {
	return nature === "Consumable" && isLiquidForm(form);
}

/** How thick a form is, to match the thickest a bottle takes (`holds`). */
const THICKNESS: Partial<Record<BathroomForm, number>> = { Liquid: 0, Gel: 1, Cream: 2, Paste: 2 };
const HOLDS_THICKNESS: Record<BottleHolds, number> = { Liquid: 0, Gel: 1, Cream: 2 };

export interface BottleKind {
	style: BottleStyle | null;
	holds: BottleHolds | null;
}

/**
 * Whether a bottle suits a product's form. A spray takes only what sprays
 * (liquids and aerosols); a cream jar only what scoops (creams, pastes, gels);
 * a squeeze or pump bottle takes anything up to the thickest it `holds` (a
 * Cream bottle takes gels and liquids too), never an aerosol.
 */
export function bottleFits(bottle: BottleKind, form: BathroomForm | null | undefined): boolean {
	if (!isLiquidForm(form) || !form) return false;
	if (bottle.style === "Spray") return form === "Liquid" || form === "Aerosol";
	if (bottle.style === "CreamJar") return form === "Cream" || form === "Paste" || form === "Gel";
	const thickness = THICKNESS[form];
	if (thickness === undefined) return false;
	return thickness <= HOLDS_THICKNESS[bottle.holds ?? "Liquid"];
}

/** One of the user's travel bottles, and how many of it are still free on this trip. */
export interface DecantBottle extends BottleKind {
	id: string;
	name: string;
	capacityMl: number | null;
	/** Copies not holding another product on this trip (its quantity less its decants). */
	free: number;
}

/**
 * The bottle a carry-on liquid could go in to pass: the smallest free one that
 * suits its form and is itself within the 100 mL limit. Null when none is.
 */
export function pickDecantBottle(form: BathroomForm | null | undefined, bottles: readonly DecantBottle[]): DecantBottle | null {
	const fitting = bottles.filter((b) => b.free > 0 && b.capacityMl != null && b.capacityMl <= TSA_CONTAINER_LIMIT_ML && bottleFits(b, form));
	fitting.sort((a, b) => a.capacityMl! - b.capacityMl! || a.name.localeCompare(b.name));
	return fitting[0] ?? null;
}

export interface ComplianceItem {
	id: string;
	name: string;
	nature: ItemNature;
	form: BathroomForm | null;
	capacityMl: number | null;
	/** The travel bottle it's decanted into, which is what goes through security. */
	bottle?: { name: string; capacityMl: number | null } | null;
	/** The container it's packed in inside the bag (a toiletry bag); null when it's loose in the bag. */
	container?: string | null;
}

export type ItemStatus =
	| "exempt" // not a consumable liquid → no limit applies
	| "compliant" // a liquid ≤ 100 mL
	| "overContainerLimit" // a liquid > 100 mL
	| "unknownCapacity"; // a liquid with no recorded size

export interface ItemResult {
	id: string;
	name: string;
	status: ItemStatus;
	/** What counts: the bottle's capacity when decanted, else the product's own. */
	capacityMl: number | null;
	/** The bottle it's decanted into, if it is. */
	decantedInto: string | null;
	/** For a liquid over the limit: a free bottle it could be decanted into to pass. */
	fix: { bottleId: string; bottleName: string; capacityMl: number } | null;
	/** The container it's packed in inside the bag; null when loose. */
	container: string | null;
}

/** The liquids in one container of a bag (or loose in it, `name` null), and what they add up to. */
export interface LiquidGroup {
	name: string | null;
	items: ItemResult[];
	/** Σ of what each counts as (its bottle when decanted); unknown sizes add nothing. */
	totalMl: number;
}

/**
 * A bag's liquids by the container they're packed in, loose ones last: what the
 * summary lists, each container with its total. Exempt things aren't liquids.
 */
export function liquidGroups(items: readonly ItemResult[]): LiquidGroup[] {
	const groups = new Map<string | null, LiquidGroup>();
	for (const item of items) {
		if (item.status === "exempt") continue;
		const group = groups.get(item.container) ?? { name: item.container, items: [], totalMl: 0 };
		group.items.push(item);
		group.totalMl += item.capacityMl ?? 0;
		groups.set(item.container, group);
	}
	return [...groups.values()].sort((a, b) => (a.name === null ? 1 : b.name === null ? -1 : a.name.localeCompare(b.name)));
}

export interface BagComplianceResult {
	status: "compliant" | "over";
	items: ItemResult[];
	liquidCount: number; // # of compliant liquid containers
	totalCompliantLiquidMl: number; // Σ capacity of compliant liquids
	quartBagMl: number;
	quartBagOver: boolean;
	overLimitItems: ItemResult[];
	violations: string[]; // human-readable, conversion-aware
}

/** The container that goes through security: the bottle when decanted. */
const countedCapacity = (item: ComplianceItem) => (item.bottle ? item.bottle.capacityMl : item.capacityMl);

function classify(item: ComplianceItem): ItemStatus {
	if (!canDecant(item.nature, item.form)) return "exempt";
	const capacityMl = countedCapacity(item);
	if (capacityMl == null) return "unknownCapacity";
	return capacityMl > TSA_CONTAINER_LIMIT_ML ? "overContainerLimit" : "compliant";
}

/**
 * Judge one bag. With the user's `bottles`, each liquid over the limit is
 * offered the smallest free bottle that suits it; a bottle offered to one item
 * isn't offered again past its free copies.
 */
export function evaluateBag(items: ComplianceItem[], bottles: readonly DecantBottle[] = []): BagComplianceResult {
	const offers = bottles.map((b) => ({ ...b }));
	const results: ItemResult[] = items.map((i) => {
		const status = classify(i);
		let fix: ItemResult["fix"] = null;
		if (status === "overContainerLimit" && !i.bottle) {
			const bottle = pickDecantBottle(i.form, offers);
			if (bottle) {
				bottle.free -= 1;
				fix = { bottleId: bottle.id, bottleName: bottle.name, capacityMl: bottle.capacityMl! };
			}
		}
		return { id: i.id, name: i.name, status, capacityMl: countedCapacity(i), decantedInto: i.bottle?.name ?? null, fix, container: i.container ?? null };
	});

	const overLimitItems = results.filter((r) => r.status === "overContainerLimit");
	const compliant = results.filter((r) => r.status === "compliant");
	const totalCompliantLiquidMl = compliant.reduce((sum, r) => sum + (r.capacityMl ?? 0), 0);
	const quartBagOver = totalCompliantLiquidMl > QUART_BAG_ML;

	const violations: string[] = [];
	for (const r of overLimitItems) {
		const ml = r.capacityMl ?? 0;
		violations.push(`${r.name}: ${formatVolume(ml, "Milliliters")} (${formatVolume(ml, "FluidOunces")}) — over the 100 mL / 3.4 fl oz limit`);
	}
	if (quartBagOver) {
		violations.push(`Liquids total ${formatVolume(totalCompliantLiquidMl, "Milliliters")} — over the ~1 quart bag`);
	}

	return {
		status: overLimitItems.length > 0 || quartBagOver ? "over" : "compliant",
		items: results,
		liquidCount: compliant.length,
		totalCompliantLiquidMl,
		quartBagMl: QUART_BAG_ML,
		quartBagOver,
		overLimitItems,
		violations,
	};
}

export interface TripBag {
	luggageProvisionId: string;
	luggageName: string;
	items: ComplianceItem[];
}

export interface TripComplianceResult {
	status: "compliant" | "over";
	bags: {
		luggageProvisionId: string;
		luggageName: string;
		result: BagComplianceResult;
	}[];
}

// Evaluate only the carry-on bags (callers pre-filter to LuggageProvision.kind = CarryOn).
// The trip's free bottles are shared across its bags: one offered in a bag isn't offered again.
export function evaluateTripCarryOn(bags: TripBag[], bottles: readonly DecantBottle[] = []): TripComplianceResult {
	const free = new Map(bottles.map((b) => [b.id, b.free]));
	const evaluated = bags.map((b) => {
		const result = evaluateBag(
			b.items,
			bottles.map((bottle) => ({ ...bottle, free: free.get(bottle.id) ?? 0 })),
		);
		for (const r of result.items) if (r.fix) free.set(r.fix.bottleId, (free.get(r.fix.bottleId) ?? 1) - 1);
		return { luggageProvisionId: b.luggageProvisionId, luggageName: b.luggageName, result };
	});
	return {
		status: evaluated.some((b) => b.result.status === "over") ? "over" : "compliant",
		bags: evaluated,
	};
}
