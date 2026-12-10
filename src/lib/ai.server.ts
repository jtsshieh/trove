import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * LLM scan-to-fill via the Claude Agent SDK, billed to the user's Claude.ai
 * subscription (CLAUDE_CODE_OAUTH_TOKEN). Single-shot: the agent reads one image
 * file and returns a JSON object of suggested fields. Best-effort — returns null
 * on any failure so the form simply isn't pre-filled.
 */
export interface ClothingTaxonomy {
	types: { name: string; category: string }[];
	brands: string[];
	colors: string[];
}

export async function scanClothing(imageBytes: Uint8Array, ext: string, taxonomy: ClothingTaxonomy): Promise<Record<string, unknown> | null> {
	const instructions = `You are identifying a single clothing item from a photo.
Existing clothing types (name — category): ${taxonomy.types.map((t) => `${t.name} (${t.category})`).join(", ")}.
Existing brands: ${taxonomy.brands.join(", ")}.
Allowed colors: ${taxonomy.colors.join(", ")}.
Prefer the closest existing type/brand/color. If the brand or type is clearly new you may propose a new value; for a new type include its category as Top, Bottom, Shoes, or Accessory (footwear is Shoes).
When the photo shows a visible sub-line / collection / model name for the brand (e.g. Nike "Dri-FIT", Uniqlo "U", Levi's "501", Adidas "Originals"), set "brandLine" to it — infer it from logos, tags, or distinctive design when you reasonably can; omit it only if there is no sensible guess.
The item's name is composed from color + brand + type, so if that combination would be too generic to tell this piece apart from another (e.g. just "White Uniqlo T-Shirt"), set "modifier" to one or two short distinguishing words drawn from the item's most salient feature — a graphic, print, or pattern motif ("pineapple", "flower", "striped"), or a notable detail. Keep it concise (no full sentences) and omit it when color + brand + type already describes the piece unambiguously.
Respond with ONLY a JSON object: {"type": string, "typeCategory"?: "Top"|"Bottom"|"Shoes"|"Accessory", "brand": string, "color": string, "brandLine"?: string, "modifier"?: string}.`;
	return runScan(imageBytes, ext, instructions);
}

export async function scanEssential(imageBytes: Uint8Array, ext: string, categories: string[]): Promise<Record<string, unknown> | null> {
	const instructions = `Identify a single travel essential (a toiletry, document, or electronic) from a photo.
For "name", read the logos and label text and produce a SPECIFIC product name that includes the brand and product line whenever they are legible — e.g. "OGX Argan Oil Conditioner", "Clear Care Plus Contact Solution", "Anker 20W USB-C Charger", "Colgate Total Toothpaste" — NOT a generic word like "Conditioner", "Solution", or "Charger". Keep it concise: brand + line + product type, with no sizes, volumes, or marketing copy. If no brand is legible, give the most specific descriptive name you can.
Allowed categories: ${categories.join(", ")}.
Respond with ONLY a JSON object: {"name": string, "category": one of the allowed categories}.`;
	return runScan(imageBytes, ext, instructions);
}

export async function scanBathroom(
	imageBytes: Uint8Array,
	ext: string,
	taxonomy: { types: string[]; brands: string[] },
): Promise<Record<string, unknown> | null> {
	const instructions = `Identify a single BATHROOM product from a photo — anything you'd find in a bathroom: body wash, shampoo, toothpaste, a toothbrush, a razor, a hair dryer, towels, toilet paper, cotton swabs, etc.
"name" is WHAT it is, WITHOUT the brand, product line or scent, as the label words it — e.g. "Face Moisturizer", "Body Wash", "Toothpaste", "Electric Toothbrush". "line" is the maker's product line when legible — e.g. "Toleriane Double Repair", "Argan Oil of Morocco", "Clinical White", "Pro 1000". "scent" is its scent, flavor or formula when printed — e.g. "Sea Salt & Cedar", "Extra Strength", "Fragrance-Free", "Mint". No sizes/volumes/marketing copy.
Classify "nature": "Consumable" for things used up and re-bought (body wash, toothpaste, toilet paper, cotton swabs), "Durable" for devices and tools kept for years (toothbrush, razor, hair dryer, tweezers), "Launderable" for reusable washables (towels, washcloths, bath mats).
Only when nature is "Consumable" AND the product is a liquid, also set "form" to its physical state: one of Liquid, Gel, Aerosol, Cream, Paste, Powder. Omit "form" for non-liquids and for appliances/launderables.
"type" is a short free-form category (e.g. "Shampoo", "Toothbrush", "Towel"); prefer one of the existing types when it fits: ${taxonomy.types.join(", ") || "(none yet)"}.
"brand" — prefer an existing brand when it matches: ${taxonomy.brands.join(", ") || "(none yet)"}; otherwise the brand you read.
Respond with ONLY a JSON object: {"name": string, "line"?: string, "scent"?: string, "nature": "Consumable"|"Durable"|"Launderable", "form"?: "Liquid"|"Gel"|"Aerosol"|"Cream"|"Paste"|"Powder", "type"?: string, "brand"?: string}.`;
	return runScan(imageBytes, ext, instructions);
}

export async function scanElectronic(imageBytes: Uint8Array, ext: string, brands: string[]): Promise<Record<string, unknown> | null> {
	const instructions = `Identify a single ELECTRONIC item from a photo — a device (iPad, laptop, phone), a charger, a cable, a power bank, a smart home product, or another accessory.
"name" is WHAT it is, WITHOUT the brand or product line — e.g. "Dual USB-C Charger", "iPad Pro 11-inch", "USB-C to Lightning Cable" — not just "Tablet" or "Cable".
"line" is the maker's product line or series when legible (e.g. "PowerIQ 3.0", "MagSafe", "PowerCore"), else omit.
Classify "kind": "Device" (a primary gadget like an iPad/Mac/phone), "Charger" (a wall adapter or wireless charging pad), "Cable", "PowerBank" (a battery pack), "SmartHome" (a smart bulb, plug, sensor, purifier or other connected home product), or "Accessory" (anything else — keyboard, pencil, case, dongle).
"brand" — prefer an existing brand when it matches: ${brands.join(", ") || "(none yet)"}; otherwise the brand you read. "model" — the model number if legible (e.g. "A2301"), else omit. "wattage" — the rated output in watts for a charger or power bank, as a number, if printed.
Respond with ONLY a JSON object: {"name": string, "kind": "Device"|"Charger"|"Cable"|"PowerBank"|"SmartHome"|"Accessory", "brand"?: string, "line"?: string, "model"?: string, "wattage"?: number}.`;
	return runScan(imageBytes, ext, instructions);
}

export async function scanDocument(imageBytes: Uint8Array, ext: string): Promise<Record<string, unknown> | null> {
	const instructions = `Identify a single travel DOCUMENT from a photo — a passport, driver's license, insurance card, boarding pass, vaccination card, etc.
Return ONLY a short generic NAME for the kind of document (e.g. "Passport", "Driver's License", "Travel Insurance Card"). Do NOT transcribe any personal details, numbers, names, or dates — only the document type as its name.
Respond with ONLY a JSON object: {"name": string}.`;
	return runScan(imageBytes, ext, instructions);
}

export async function scanContainer(imageBytes: Uint8Array, ext: string, types: string[]): Promise<Record<string, unknown> | null> {
	const instructions = `Identify a single packing CONTAINER from a photo — a packing cube, toiletry bag, pouch, cosmetics case, shoe bag, or similar. These go INSIDE luggage.
For "name", produce a short descriptive name (e.g. "Blue packing cube", "Toiletry bag").
Also guess which kind of items it most likely holds, choosing from the allowed types (${types.join(", ")}): a toiletry/cosmetics/wash bag holds Essentials; a packing cube / clothes pouch holds Clothes.
Respond with ONLY a JSON object: {"name": string, "type": one of the allowed types}.`;
	return runScan(imageBytes, ext, instructions);
}

export async function scanLuggage(imageBytes: Uint8Array, ext: string): Promise<Record<string, unknown> | null> {
	const instructions = `Identify a single piece of LUGGAGE from a photo — a suitcase, carry-on, backpack, duffel, or garment bag.
For "name", produce a short descriptive name (e.g. "Black hardshell carry-on", "Patagonia backpack") — include the brand if a logo is legible.
Respond with ONLY a JSON object: {"name": string}.`;
	return runScan(imageBytes, ext, instructions);
}

/**
 * Which kind of photo this is: a receipt, or one thing to add, and which app
 * keeps that thing. Its name is a fallback for apps without a scanner of their own.
 */
export async function routePhoto(imageBytes: Uint8Array, ext: string): Promise<Record<string, unknown> | null> {
	const instructions = `Decide what this photo is for a home inventory app.
If it is a store receipt, an order confirmation or an invoice (a list of things bought with prices), "kind" is "receipt".
Otherwise it shows one thing to add, "kind" is "product", and "app" is where it's kept:
"closet" for clothing, shoes and accessories you wear; "electronics" for devices, chargers, cables, power banks, smart home products and their cases; "bathroom" for toiletries, cosmetics, towels and bathroom tools; "gear" for outdoor, sports and travel gear and tools; "home" for furniture, decor, kitchen and household things; "luggage" for suitcases, backpacks and duffels; "containers" for packing cubes, pouches and toiletry bags; "documents" for passports, IDs, cards and papers.
"name" is a short name for the thing (brand + what it is, e.g. "Patagonia Down Sweater"). For a document give only its kind (e.g. "Passport"), never anything printed on it.
Respond with ONLY a JSON object: {"kind": "receipt"|"product", "app"?: string, "name"?: string}.`;
	return runScan(imageBytes, ext, instructions);
}

/**
 * The items bought on a receipt. Only the store, order number, date and lines are
 * read; the caller passes the result through sanitizeReceipt before keeping any of it.
 */
export async function scanReceipt(imageBytes: Uint8Array, ext: string): Promise<Record<string, unknown> | null> {
	const instructions = `Read this store receipt, order confirmation or invoice.
Return ONLY: the store or retailer name ("store", e.g. "Target", "REI", "Amazon"), the order or receipt number if printed ("orderNumber"), the purchase date as yyyy-mm-dd ("date"), and each item bought ("lines").
For each line: "name" — the product as printed, expanded from abbreviations when obvious; "quantity" — a whole number, 1 if not shown; "unitPrice" — the price paid for ONE unit as a number in the receipt's currency; "listPrice" — the price before a discount when one is shown, else omit; "app" — where it would be kept: "closet" (clothing), "electronics", "bathroom" (toiletries, towels), "gear" (outdoor, sports, travel gear), or "home" (furniture, household).
NEVER include: any address (store, shipping or billing), phone numbers, email addresses, card or account numbers (even masked or last 4 digits), payment method, the name of the customer, cardholder, recipient or cashier, member numbers, or loyalty IDs. Leave out subtotal, tax, total, discounts, fees, payment and change lines; they are not items.
Respond with ONLY a JSON object: {"store"?: string, "orderNumber"?: string, "date"?: string, "lines": [{"name": string, "quantity"?: number, "unitPrice"?: number, "listPrice"?: number, "app"?: string}]}.`;
	return runScan(imageBytes, ext, instructions);
}

async function runScan(imageBytes: Uint8Array, ext: string, instructions: string): Promise<Record<string, unknown> | null> {
	let dir: string | undefined;
	try {
		// Loosely typed: the Agent SDK surface is exercised at runtime, not built.
		const sdk: any = await import("@anthropic-ai/claude-agent-sdk");
		dir = await mkdtemp(path.join(tmpdir(), "scan-"));
		const file = path.join(dir, `image.${ext.replace(/[^a-z0-9]/gi, "") || "jpg"}`);
		await writeFile(file, imageBytes);

		let text = "";
		for await (const message of sdk.query({
			prompt: `Read the image at ${file}. ${instructions}`,
			options: {
				model: process.env.AI_MODEL || "claude-opus-5-5",
				maxTurns: 4,
				allowedTools: ["Read"],
				permissionMode: "bypassPermissions",
			},
		})) {
			if (message?.type === "result" && typeof message.result === "string") {
				text = message.result;
			}
		}
		return extractJson(text);
	} catch (error) {
		console.error("scan failed", error);
		return null;
	} finally {
		if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
	}
}

function extractJson(text: string): Record<string, unknown> | null {
	const match = text.match(/\{[\s\S]*\}/);
	if (!match) return null;
	try {
		return JSON.parse(match[0]) as Record<string, unknown>;
	} catch {
		return null;
	}
}
