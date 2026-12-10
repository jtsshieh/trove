import { describe, expect, it } from "vitest";

import { anchorOf, sameAnchor } from "./anchor";

const h = (placeId: string, quantity: number, state: "Stored" | "Out" = "Stored", since = "2026-01-01", outTo: string | null = null) => ({
	placeId,
	quantity,
	state,
	outTo,
	since: new Date(since),
});

describe("anchorOf", () => {
	it("is nothing when nothing is placed", () => {
		expect(anchorOf([])).toBeNull();
	});

	it("is the biggest holding kept somewhere, the oldest on a tie", () => {
		expect(anchorOf([h("dorm", 1), h("home", 2)])?.placeId).toBe("home");
		expect(anchorOf([h("dorm", 1, "Stored", "2026-02-01"), h("home", 1, "Stored", "2026-01-01")])?.placeId).toBe("home");
	});

	it("stays with what's kept while some is out, and goes out with the last of it", () => {
		expect(anchorOf([h("home", 3, "Out", "2026-01-01", "Tokyo"), h("home", 1)])?.state).toBe("Stored");
		expect(anchorOf([h("home", 1, "Out", "2026-01-01", "Tokyo")])?.outTo).toBe("Tokyo");
	});
});

describe("sameAnchor", () => {
	it("tells a move, a check-out and nothing changing apart", () => {
		expect(sameAnchor(h("home", 1), h("home", 1))).toBe(true);
		expect(sameAnchor(h("home", 1), h("dorm", 1))).toBe(false);
		expect(sameAnchor(h("home", 1), h("home", 1, "Out", "2026-01-01", "Tokyo"))).toBe(false);
		expect(sameAnchor(null, null)).toBe(true);
	});
});
