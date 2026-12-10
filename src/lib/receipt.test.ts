import { describe, expect, it } from "vitest";

import { matchScore, sanitizeReceipt } from "./receipt";

describe("sanitizeReceipt", () => {
	it("keeps the store, order number, day and the lines bought", () => {
		const r = sanitizeReceipt({
			store: "Target",
			orderNumber: "#102-4455",
			date: "2026-11-03",
			lines: [
				{ name: "Aesop Shampoo 500mL", quantity: 2, unitPrice: 39, app: "bathroom" },
				{ name: "Anker USB-C Cable", unitPrice: "12.99", listPrice: "15.99", app: "electronics" },
			],
		});
		expect(r).toEqual({
			store: "Target",
			orderNumber: "102-4455",
			date: "2026-11-03",
			lines: [
				{ name: "Aesop Shampoo 500mL", quantity: 2, unitPriceCents: 3900, listPriceCents: null, app: "bathroom" },
				{ name: "Anker USB-C Cable", quantity: 1, unitPriceCents: 1299, listPriceCents: 1599, app: "electronics" },
			],
		});
	});

	it("drops card, phone and address details wherever they turn up", () => {
		const r = sanitizeReceipt({
			store: "Target 1234 Main Street (555) 123-4567",
			orderNumber: "4111 1111 1111 1111",
			date: "yesterday",
			lines: [
				{ name: "VISA **** 1234", unitPrice: 50 },
				{ name: "Subtotal", unitPrice: 50 },
				{ name: "Ship to 55 Elm Rd", unitPrice: 0 },
				{ name: "Towel call 555-123-4567 jane@example.com", unitPrice: 9 },
			],
		})!;
		expect(r.store).toBe("Target");
		expect(r.orderNumber).toBeNull();
		expect(r.date).toBeNull();
		expect(r.lines).toEqual([{ name: "Towel call", quantity: 1, unitPriceCents: 900, listPriceCents: null, app: null }]);
	});

	it("drops a masked card given as the order number, and an unknown app", () => {
		const r = sanitizeReceipt({ orderNumber: "XXXX4242", lines: [{ name: "Hat", app: "garage" }] })!;
		expect(r.orderNumber).toBeNull();
		expect(r.lines[0].app).toBeNull();
	});

	it("is null for what isn't a receipt at all", () => {
		expect(sanitizeReceipt("nope")).toBeNull();
	});
});

describe("matchScore", () => {
	it("counts the item's words the line has, abbreviations too", () => {
		expect(matchScore("AESOP SHAMP 500ML", "Aesop Shampoo")).toBe(1);
		expect(matchScore("Phone Charger 20W", "Anker Phone Charger")).toBeCloseTo(2 / 3);
		expect(matchScore("Socks", "Apple iPad")).toBe(0);
	});
});
