import { describe, expect, it } from "vitest";

import {
	bottleFits,
	canDecant,
	type ComplianceItem,
	type DecantBottle,
	evaluateBag,
	evaluateTripCarryOn,
	isLiquidForm,
	liquidGroups,
	pickDecantBottle,
} from "./liquids-compliance";

const item = (over: Partial<ComplianceItem>): ComplianceItem => ({
	id: "x",
	name: "X",
	nature: "Consumable",
	form: "Liquid",
	capacityMl: 50,
	...over,
});

describe("liquids-compliance", () => {
	it("isLiquidForm", () => {
		expect(isLiquidForm("Liquid")).toBe(true);
		expect(isLiquidForm("Gel")).toBe(true);
		expect(isLiquidForm("Paste")).toBe(true);
		expect(isLiquidForm("Powder")).toBe(false);
		expect(isLiquidForm(null)).toBe(false);
	});

	it("classifies a mixed bag", () => {
		const r = evaluateBag([
			item({ id: "soap", name: "Bar Soap", form: null }), // exempt (non-liquid)
			item({ id: "tb", name: "Toothbrush", nature: "Durable", form: null }), // exempt
			item({ id: "towel", name: "Towel", nature: "Launderable", form: null }), // exempt
			item({ id: "sun", name: "Sunscreen", capacityMl: 88 }), // compliant
			item({ id: "sh", name: "Shampoo", capacityMl: 250 }), // over the limit
			item({ id: "unk", name: "Mystery", capacityMl: null }), // unknown capacity
		]);
		expect(r.status).toBe("over");
		expect(r.overLimitItems.map((i) => i.id)).toEqual(["sh"]);
		expect(r.liquidCount).toBe(1); // only the sunscreen is a compliant liquid
		expect(r.items.find((i) => i.id === "unk")?.status).toBe("unknownCapacity");
		expect(r.violations.length).toBeGreaterThan(0);
	});

	it("flags quart-bag overflow", () => {
		const many = Array.from({ length: 11 }, (_, i) => item({ id: `b${i}`, capacityMl: 100 }));
		const r = evaluateBag(many); // 11 × 100 mL = 1100 mL > 1000
		expect(r.quartBagOver).toBe(true);
		expect(r.status).toBe("over");
	});

	it("an all-compliant bag passes", () => {
		const r = evaluateBag([item({ capacityMl: 50 }), item({ capacityMl: 100 })]);
		expect(r.status).toBe("compliant");
		expect(r.overLimitItems).toHaveLength(0);
	});

	it("trip verdict is over if any carry-on bag is over", () => {
		const r = evaluateTripCarryOn([
			{ luggageProvisionId: "a", luggageName: "Carry-on", items: [item({ capacityMl: 250 })] },
			{ luggageProvisionId: "b", luggageName: "Personal", items: [item({ capacityMl: 50 })] },
		]);
		expect(r.status).toBe("over");
	});

	it("a decanted liquid counts as its bottle, not its own size", () => {
		const r = evaluateBag([item({ id: "cl", name: "Cleanser", capacityMl: 236, bottle: { name: "89 mL bottle", capacityMl: 89 } })]);
		expect(r.status).toBe("compliant");
		expect(r.items[0]).toMatchObject({ status: "compliant", capacityMl: 89, decantedInto: "89 mL bottle" });
		expect(r.totalCompliantLiquidMl).toBe(89);
	});

	it("a bottle over 100 mL is still over, and one of unknown size is unknown", () => {
		expect(evaluateBag([item({ capacityMl: 50, bottle: { name: "Big", capacityMl: 120 } })]).status).toBe("over");
		expect(evaluateBag([item({ capacityMl: 50, bottle: { name: "?", capacityMl: null } })]).items[0].status).toBe("unknownCapacity");
	});

	it("only consumable liquids can be decanted", () => {
		expect(canDecant("Consumable", "Cream")).toBe(true);
		expect(canDecant("Consumable", "Powder")).toBe(false);
		expect(canDecant("Durable", "Liquid")).toBe(false);
	});

	it("a bottle takes only the forms it suits", () => {
		const squeezeCream = { style: "Squeeze", holds: "Cream" } as const;
		const squeezeLiquid = { style: "Squeeze", holds: "Liquid" } as const;
		expect(bottleFits(squeezeCream, "Liquid")).toBe(true);
		expect(bottleFits(squeezeCream, "Cream")).toBe(true);
		expect(bottleFits(squeezeCream, "Aerosol")).toBe(false);
		expect(bottleFits(squeezeLiquid, "Gel")).toBe(false);
		expect(bottleFits({ style: "Spray", holds: "Liquid" }, "Aerosol")).toBe(true);
		expect(bottleFits({ style: "Spray", holds: "Liquid" }, "Cream")).toBe(false);
		expect(bottleFits({ style: "CreamJar", holds: "Cream" }, "Aerosol")).toBe(false);
		expect(bottleFits({ style: "CreamJar", holds: "Cream" }, "Cream")).toBe(true);
		expect(bottleFits(squeezeCream, "Powder")).toBe(false);
	});

	const bottle = (over: Partial<DecantBottle>): DecantBottle => ({ id: "b", name: "B", capacityMl: 89, style: "Squeeze", holds: "Cream", free: 1, ...over });

	it("picks the smallest free bottle that fits and is within the limit", () => {
		const bottles = [
			bottle({ id: "big", capacityMl: 89 }),
			bottle({ id: "small", capacityMl: 60 }),
			bottle({ id: "taken", capacityMl: 30, free: 0 }),
			bottle({ id: "spray", capacityMl: 20, style: "Spray", holds: "Liquid" }),
			bottle({ id: "huge", capacityMl: 150 }),
		];
		expect(pickDecantBottle("Cream", bottles)?.id).toBe("small");
		expect(pickDecantBottle("Liquid", bottles)?.id).toBe("spray");
		expect(pickDecantBottle("Aerosol", [bottle({})])).toBeNull();
	});

	it("offers each over-limit liquid a free bottle, not the same one twice", () => {
		const r = evaluateTripCarryOn(
			[
				{ luggageProvisionId: "a", luggageName: "Carry-on", items: [item({ id: "sh", capacityMl: 250 }), item({ id: "cd", capacityMl: 250 })] },
				{ luggageProvisionId: "b", luggageName: "Personal", items: [item({ id: "lo", capacityMl: 250 })] },
			],
			[bottle({ id: "small", capacityMl: 60 }), bottle({ id: "big", capacityMl: 89, free: 2 })],
		);
		const fixes = r.bags.flatMap((b) => b.result.items.map((i) => i.fix?.bottleId ?? null));
		expect(fixes).toEqual(["small", "big", "big"]);
	});

	it("no fix is offered when no bottle is free", () => {
		const r = evaluateBag([item({ capacityMl: 250 })], [bottle({ free: 0 })]);
		expect(r.items[0].fix).toBeNull();
	});

	it("groups a bag's liquids by container, totaling what each counts as", () => {
		const r = evaluateBag([
			item({ id: "a", name: "Wash", capacityMl: 250, container: "Toiletry bag", bottle: { name: "Bottle", capacityMl: 89 } }),
			item({ id: "b", name: "Gel", capacityMl: 60, container: "Toiletry bag" }),
			item({ id: "c", name: "Spray", capacityMl: 150 }),
			item({ id: "d", name: "Brush", nature: "Durable", form: null, container: "Toiletry bag" }),
		]);
		const groups = liquidGroups(r.items);
		expect(groups.map((g) => [g.name, g.totalMl, g.items.map((i) => i.id)])).toEqual([
			["Toiletry bag", 149, ["a", "b"]],
			[null, 150, ["c"]],
		]);
	});
});
