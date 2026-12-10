import { z } from "zod";

/**
 * A receipt as Trove keeps it: the store, the order number, the day and the
 * lines bought. Nothing else crosses over: no addresses, card or phone numbers,
 * or names of who shopped, shipped or rang it up. The model is told so, and
 * {@link sanitizeReceipt} makes sure of it whatever comes back.
 */

export const CAPTURE_APPS = ["closet", "electronics", "bathroom", "gear", "home", "luggage", "containers", "documents"] as const;
export type CaptureApp = (typeof CAPTURE_APPS)[number];

/** The apps a receipt's line can be a new item in. */
export const RECEIPT_APPS = ["closet", "electronics", "bathroom", "gear", "home"] as const;
export type ReceiptApp = (typeof RECEIPT_APPS)[number];

export interface ReceiptLine {
	name: string;
	quantity: number;
	unitPriceCents: number | null;
	listPriceCents: number | null;
	/** Which app it most likely belongs in, for adding it as a new item. */
	app: ReceiptApp | null;
}

export interface Receipt {
	store: string | null;
	orderNumber: string | null;
	/** yyyy-mm-dd. */
	date: string | null;
	lines: ReceiptLine[];
}

/** A run of 12–19 digits (spaces or dashes between): a card or account number. */
const LONG_NUMBER = /(?:\d[ -]?){11,18}\d/g;
/** A North American phone number, or an international one. */
const PHONE = /(?:\+?\d{1,3}[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}/g;
/** A masked card ("**** 1234", "XXXX1234", "ending in 1234"). */
const MASKED = /(?:[*x•]{2,}[ -]?)+\d{2,4}|ending (?:in )?\d{4}/gi;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;
/** A street address ("123 Main St"). */
const STREET =
	/\b\d{1,6}\s+(?:[A-Z][\w.]*\s+){1,4}(?:st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|way|ct|court|pl|place|pkwy|parkway|hwy|highway|suite|ste)\b\.?/gi;
/** Lines that are the receipt's bookkeeping, not something bought. */
const NOT_AN_ITEM =
	/\b(?:sub ?total|total|tax|vat|gst|hst|change due|change|cash|tender|balance|visa|mastercard|master card|amex|american express|discover|debit|credit|card|auth|approval|ship(?:ping)? to|bill(?:ing)? to|sold to|address|phone|tel|cashier|member|customer|thank you|savings|you saved)\b/i;

const scrub = (text: string) =>
	text.replace(EMAIL, "").replace(MASKED, "").replace(PHONE, "").replace(LONG_NUMBER, "").replace(STREET, "").replace(/\s+/g, " ").trim();

/** A card number passes the Luhn check; an order number almost never does at that length. */
function luhn(digits: string) {
	let sum = 0;
	for (let i = 0; i < digits.length; i++) {
		let d = Number(digits[digits.length - 1 - i]);
		if (i % 2 === 1) {
			d *= 2;
			if (d > 9) d -= 9;
		}
		sum += d;
	}
	return sum % 10 === 0;
}

function orderNumber(raw: unknown): string | null {
	if (typeof raw !== "string" && typeof raw !== "number") return null;
	const text = String(raw).trim().replace(/^#/, "");
	if (!text || text.length > 40) return null;
	if (new RegExp(MASKED.source, "i").test(text) || new RegExp(EMAIL.source).test(text)) return null;
	const digits = text.replace(/[ -]/g, "");
	if (/^\d{13,19}$/.test(digits) && luhn(digits)) return null;
	if (new RegExp(`^${PHONE.source}$`).test(text)) return null;
	return text;
}

function cents(raw: unknown): number | null {
	const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.replace(/[^0-9.]/g, "")) : NaN;
	if (!Number.isFinite(n) || n < 0 || n > 100_000) return null;
	return Math.round(n * 100);
}

function day(raw: unknown): string | null {
	if (typeof raw !== "string") return null;
	const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
	if (!match) return null;
	const date = new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00Z`);
	return Number.isNaN(date.getTime()) ? null : `${match[1]}-${match[2]}-${match[3]}`;
}

const rawSchema = z
	.object({
		store: z.unknown(),
		orderNumber: z.unknown(),
		date: z.unknown(),
		lines: z.array(z.record(z.string(), z.unknown())).max(200).catch([]),
	})
	.partial();

/** Whatever the model read, cut down to what a receipt may keep. */
export function sanitizeReceipt(raw: unknown): Receipt | null {
	const parsed = rawSchema.safeParse(raw);
	if (!parsed.success) return null;
	const { store, date, lines = [] } = parsed.data;
	const storeName = typeof store === "string" ? scrub(store.split("\n")[0]).slice(0, 80) || null : null;
	const kept: ReceiptLine[] = [];
	for (const line of lines.slice(0, 100)) {
		if (typeof line.name !== "string") continue;
		if (NOT_AN_ITEM.test(line.name)) continue;
		const name = scrub(line.name).slice(0, 120);
		if (name.length < 2) continue;
		const quantity = Math.min(999, Math.max(1, Math.round(Number(line.quantity) || 1)));
		const app = RECEIPT_APPS.find((a) => a === line.app) ?? null;
		kept.push({ name, quantity, unitPriceCents: cents(line.unitPrice), listPriceCents: cents(line.listPrice), app });
	}
	return { store: storeName, orderNumber: orderNumber(parsed.data.orderNumber), date: day(date), lines: kept };
}

/** Lowercase words, punctuation dropped, for matching a line to an item. */
const tokens = (text: string) =>
	text
		.toLowerCase()
		.replace(/['’]/g, "")
		.split(/[^\p{L}\p{N}]+/u)
		.filter((w) => w.length > 1);

/**
 * How well a receipt line names an item, 0 to 1: the share of the item's words
 * the line has (receipts abbreviate, so a prefix counts).
 */
export function matchScore(line: string, item: string): number {
	const have = tokens(line);
	const want = tokens(item);
	if (!want.length || !have.length) return 0;
	const hit = want.filter((w) => have.some((h) => h === w || (h.length >= 3 && w.startsWith(h)) || (w.length >= 3 && h.startsWith(w)))).length;
	return hit / want.length;
}
