import { describe, expect, it } from "vitest";

import { countNote, tallyTotal, unitsToRemove } from "./count-model";

describe("countNote", () => {
	it("names only what changed", () => {
		expect(countNote({ inUse: 1, spare: 4, refills: 0 }, { inUse: 2, spare: 3, refills: 0 })).toBe("in use 1 → 2 · spare 4 → 3");
		expect(countNote({ inUse: 0, spare: 0, refills: 1 }, { inUse: 0, spare: 0, refills: 3 })).toBe("refills 1 → 3");
	});

	it("is null when the count matches", () => {
		expect(countNote({ inUse: 1, spare: 2, refills: 0 }, { inUse: 1, spare: 2, refills: 0 })).toBeNull();
	});

	it("totals every kind", () => {
		expect(tallyTotal({ inUse: 1, spare: 2, refills: 3 })).toBe(6);
	});
});

describe("unitsToRemove", () => {
	const u = (id: string, batchId: string | null, placeId: string, openedAt: string | null = null) => ({
		id,
		batchId,
		placeId,
		openedAt: openedAt ? new Date(openedAt) : null,
	});

	it("takes ones a count added first, then ones away from where new ones go", () => {
		const units = [u("a", "b1", "stock"), u("b", "b1", "shelf"), u("c", null, "stock"), u("d", null, "shelf")];
		expect(unitsToRemove(units, 1, "stock").map((x) => x.id)).toEqual(["d"]);
		expect(unitsToRemove(units, 3, "stock").map((x) => x.id)).toEqual(["d", "c", "b"]);
	});

	it("keeps the longest-open ones", () => {
		const units = [u("a", "b1", "bath", "2026-01-01"), u("b", "b1", "bath", "2026-06-01")];
		expect(unitsToRemove(units, 1, "bath").map((x) => x.id)).toEqual(["b"]);
	});

	it("takes nothing for nothing", () => {
		expect(unitsToRemove([u("a", null, "x")], 0, "x")).toEqual([]);
	});
});
