import "dotenv/config";

import { hash } from "argon2";
import { startOfDay } from "date-fns";
import { LexoRank } from "lexorank";

import { essentialItemFk } from "../src/app/(app)/trips/[tripId]/_data/essential-item";
import { defaultPlacesCreate } from "../src/lib/domains/places/defaults";
import { createPrismaClient } from "../src/lib/sqlite";
import {
	BathroomCategory,
	BathroomForm,
	BottleHolds,
	BottleStyle,
	ItemNature,
	UnitState,
	ClothingCategory,
	ContainerType,
	ElectronicKind,
	LuggageKind,
	ProvisionSection,
	SizeSystem,
	UserRole,
} from "../src/generated/prisma/enums";

const prisma = createPrismaClient();

const clothingTypes: { name: string; category: ClothingCategory }[] = [
	// Tops
	{ name: "T-Shirt", category: ClothingCategory.Top },
	{ name: "Long Sleeve Shirt", category: ClothingCategory.Top },
	{ name: "Tank Top", category: ClothingCategory.Top },
	{ name: "Polo", category: ClothingCategory.Top },
	{ name: "Dress Shirt", category: ClothingCategory.Top },
	{ name: "Flannel", category: ClothingCategory.Top },
	{ name: "Hoodie", category: ClothingCategory.Top },
	{ name: "Sweater", category: ClothingCategory.Top },
	{ name: "Sweatshirt", category: ClothingCategory.Top },
	{ name: "Jacket", category: ClothingCategory.Top },
	{ name: "Coat", category: ClothingCategory.Top },
	// Bottoms
	{ name: "Jeans", category: ClothingCategory.Bottom },
	{ name: "Chinos", category: ClothingCategory.Bottom },
	{ name: "Dress Pants", category: ClothingCategory.Bottom },
	{ name: "Shorts", category: ClothingCategory.Bottom },
	{ name: "Sweatpants", category: ClothingCategory.Bottom },
	{ name: "Joggers", category: ClothingCategory.Bottom },
	{ name: "Leggings", category: ClothingCategory.Bottom },
	{ name: "Skirt", category: ClothingCategory.Bottom },
	// Shoes
	{ name: "Sneakers", category: ClothingCategory.Shoes },
	{ name: "Running Shoes", category: ClothingCategory.Shoes },
	{ name: "Hiking Shoes", category: ClothingCategory.Shoes },
	{ name: "Dress Shoes", category: ClothingCategory.Shoes },
	{ name: "Boots", category: ClothingCategory.Shoes },
	{ name: "Loafers", category: ClothingCategory.Shoes },
	{ name: "Sandals", category: ClothingCategory.Shoes },
	{ name: "Slides", category: ClothingCategory.Shoes },
	// Accessories
	{ name: "Socks", category: ClothingCategory.Accessory },
	{ name: "Underwear", category: ClothingCategory.Accessory },
	{ name: "Hat", category: ClothingCategory.Accessory },
	{ name: "Beanie", category: ClothingCategory.Accessory },
	{ name: "Belt", category: ClothingCategory.Accessory },
	{ name: "Scarf", category: ClothingCategory.Accessory },
	{ name: "Gloves", category: ClothingCategory.Accessory },
	{ name: "Tie", category: ClothingCategory.Accessory },
	{ name: "Sunglasses", category: ClothingCategory.Accessory },
];

const brands = ["Uniqlo", "Nike", "Adidas", "Patagonia", "Away", "Levi's"];

export async function runSeed() {
	const password = await hash("jtsshieh");
	const user = await prisma.user.upsert({
		where: { username: "jtsshieh" },
		update: { password, role: UserRole.ADMIN },
		create: { username: "jtsshieh", password, role: UserRole.ADMIN, places: defaultPlacesCreate() },
	});
	console.log("seeded dev user (jtsshieh)");
	// Places are per-user too; an e2e reset wipes them while keeping the user.
	if ((await prisma.place.count({ where: { userId: user.id } })) === 0) {
		await prisma.user.update({ where: { id: user.id }, data: { places: defaultPlacesCreate() } });
	}

	// Brands + clothing types are now per-user — create them owned by the dev user.
	for (const type of clothingTypes) {
		await prisma.clothingType.upsert({
			where: { userId_name: { userId: user.id, name: type.name } },
			update: { category: type.category },
			create: { ...type, userId: user.id, sizeSystem: type.category === ClothingCategory.Shoes ? SizeSystem.Shoe : SizeSystem.Letter },
		});
	}
	console.log(`seeded ${clothingTypes.length} clothing types`);

	for (const name of brands) {
		await prisma.brand.upsert({
			where: { userId_name: { userId: user.id, name } },
			update: { inCloset: true },
			create: { name, inCloset: true, userId: user.id },
		});
	}
	console.log(`seeded ${brands.length} brands`);

	// ——— Catalog the dev user owns (idempotent by name/attributes) ———
	async function ensureLuggage(name: string, order: string, quantity = 1) {
		const found = await prisma.luggage.findFirst({
			where: { userId: user.id, name },
		});
		return (
			found ??
			(await prisma.luggage.create({
				data: { name, order, quantity, userId: user.id },
			}))
		);
	}
	async function ensureContainer(
		name: string,
		type: ContainerType,
		order: string,
		quantity = 1,
		bottle?: { capacityMl: number; style: BottleStyle; holds: BottleHolds },
	) {
		const found = await prisma.container.findFirst({
			where: { userId: user.id, name },
		});
		return (
			found ??
			(await prisma.container.create({
				data: { name, type, order, quantity, ...bottle, userId: user.id },
			}))
		);
	}
	// Helper to tag/ensure a Brand carries a domain (brands are shared across apps
	// but each app's picker filters by its own flag).
	async function ensureBrand(name: string, flag: "inCloset" | "inBathroom" | "inElectronics") {
		return prisma.brand.upsert({
			where: { userId_name: { userId: user.id, name } },
			update: { [flag]: true },
			create: { name, [flag]: true, userId: user.id },
		});
	}
	// Manual wardrobe order is a single per-user lexorank scope; seed pieces get
	// incrementing ranks in creation order so drag-to-reorder has well-spaced values.
	let clothingRank = LexoRank.middle();
	async function ensureClothing(c: { brandName: string; typeName: string; color: string; quantity?: number }) {
		const found = await prisma.clothing.findFirst({
			where: {
				userId: user.id,
				brandName: c.brandName,
				typeName: c.typeName,
				color: c.color,
				brandLine: null,
				modifier: null,
			},
		});
		return (
			found ??
			(await prisma.clothing.create({
				data: {
					brandName: c.brandName,
					typeName: c.typeName,
					color: c.color,
					quantity: c.quantity ?? 1,
					order: (clothingRank = clothingRank.genNext()).toString(),
					user: { connect: { id: user.id } },
					// Brands/types are seeded above for this user — connect by composite.
					brand: {
						connect: { userId_name: { userId: user.id, name: c.brandName } },
					},
					type: {
						connect: { userId_name: { userId: user.id, name: c.typeName } },
					},
				},
			}))
		);
	}

	let lr = LexoRank.middle();
	// Carry-on owns 3 so the trip can hold multiple Carry-on suitcases (quantity flow).
	await ensureLuggage("Carry-on", (lr = lr.genNext()).toString(), 3);
	await ensureLuggage("Weekender Duffel", (lr = lr.genNext()).toString());
	let cr = LexoRank.middle();
	await ensureContainer("Toiletry Pouch", ContainerType.Essentials, (cr = cr.genNext()).toString());
	// Packing Cube owns 3 so the trip can hold multiple Packing Cubes (quantity flow).
	await ensureContainer("Packing Cube", ContainerType.Clothes, (cr = cr.genNext()).toString(), 3);
	// A travel bottle a liquid can be decanted into on a trip (it's placed at Home below).
	await ensureContainer("Travel Bottle", ContainerType.Bottle, (cr = cr.genNext()).toString(), 1, {
		capacityMl: 89,
		style: BottleStyle.Squeeze,
		holds: BottleHolds.Cream,
	});

	// ——— Bathroom catalog ———
	// Each catalog kind owns a per-user lexorank scope so its app grid renders in a
	// stable, drag-reorderable order.
	let bathroomRank = LexoRank.middle();
	async function ensureBathroomProduct(p: {
		name: string;
		nature: (typeof ItemNature)[keyof typeof ItemNature];
		form?: (typeof BathroomForm)[keyof typeof BathroomForm];
		brandName?: string;
		type?: string;
		category?: (typeof BathroomCategory)[keyof typeof BathroomCategory];
	}) {
		const found = await prisma.bathroomProduct.findFirst({
			where: { userId: user.id, name: p.name, brandName: p.brandName ?? null },
		});
		if (found) return found;
		let brandConnect = {};
		if (p.brandName) {
			const brand = await ensureBrand(p.brandName, "inBathroom");
			brandConnect = { brandName: p.brandName, brandId: brand.id };
		}
		let typeConnect = {};
		if (p.type) {
			const type = await prisma.bathroomType.upsert({
				where: { userId_name: { userId: user.id, name: p.type } },
				update: {},
				create: { name: p.type, category: p.category, userId: user.id },
			});
			typeConnect = { typeName: p.type, typeId: type.id };
		}
		const product = await prisma.bathroomProduct.create({
			data: {
				name: p.name,
				form: p.form ?? null,
				order: (bathroomRank = bathroomRank.genNext()).toString(),
				userId: user.id,
				...brandConnect,
				...typeConnect,
			},
		});
		// How it's tracked lives on its item row (made by a trigger).
		await prisma.item.update({ where: { bathroomProductId: product.id }, data: { nature: p.nature } });
		return product;
	}
	async function ensureBathroomVariant(v: { productId: string; label: string; capacityMl?: number; order: string }) {
		const { id: itemId } = await prisma.item.findUniqueOrThrow({ where: { bathroomProductId: v.productId } });
		const found = await prisma.itemVariant.findFirst({
			where: { itemId, label: v.label },
		});
		return (
			found ??
			(await prisma.itemVariant.create({
				data: {
					itemId,
					label: v.label,
					capacityMl: v.capacityMl ?? null,
					order: v.order,
				},
			}))
		);
	}

	// Shampoo: a consumable liquid with a full-size (over-100mL) + a travel variant.
	// The full-size variant gets a batch that spawns InStock units.
	const shampoo = await ensureBathroomProduct({
		name: "Shampoo",
		nature: ItemNature.Consumable,
		form: BathroomForm.Liquid,
		brandName: "Aesop",
		type: "Hair Care",
		category: BathroomCategory.HairBody,
	});
	let shampooVariantRank = LexoRank.middle();
	const shampooFull = await ensureBathroomVariant({
		productId: shampoo.id,
		label: "250 mL",
		capacityMl: 250,
		order: (shampooVariantRank = shampooVariantRank.genNext()).toString(),
	});
	await ensureBathroomVariant({
		productId: shampoo.id,
		label: "100 mL Travel",
		capacityMl: 100,
		order: (shampooVariantRank = shampooVariantRank.genNext()).toString(),
	});
	// A batch on the full-size variant → spawns 3 InStock units (idempotent by count).
	const shampooUnitCount = await prisma.itemUnit.count({
		where: { variantId: shampooFull.id },
	});
	if (shampooUnitCount === 0) {
		const batch = await prisma.itemBatch.create({
			data: { variantId: shampooFull.id, quantity: 3, userId: user.id },
		});
		await prisma.itemUnit.createMany({
			data: Array.from({ length: 3 }, () => ({
				variantId: shampooFull.id,
				batchId: batch.id,
				state: UnitState.InStock,
				userId: user.id,
			})),
		});
	}

	// Toothbrush: an appliance (durable device, no form/liquid tracking).
	const toothbrush = await ensureBathroomProduct({
		name: "Toothbrush",
		nature: ItemNature.Durable,
		type: "Oral Care",
		category: BathroomCategory.OralCare,
	});
	let toothbrushVariantRank = LexoRank.middle();
	await ensureBathroomVariant({
		productId: toothbrush.id,
		label: "Standard",
		order: (toothbrushVariantRank = toothbrushVariantRank.genNext()).toString(),
	});

	// Bath Towel: a launderable item with a single unit set Dirty (mid clean/dirty cycle).
	const towel = await ensureBathroomProduct({
		name: "Bath Towel",
		nature: ItemNature.Launderable,
		type: "Towel",
	});
	let towelVariantRank = LexoRank.middle();
	const towelVariant = await ensureBathroomVariant({
		productId: towel.id,
		label: "Bath",
		order: (towelVariantRank = towelVariantRank.genNext()).toString(),
	});
	const towelUnitCount = await prisma.itemUnit.count({
		where: { variantId: towelVariant.id },
	});
	if (towelUnitCount === 0) {
		await prisma.itemUnit.create({
			data: {
				variantId: towelVariant.id,
				state: UnitState.Dirty,
				userId: user.id,
			},
		});
	}

	// ——— Electronics catalog ———
	let electronicRank = LexoRank.middle();
	async function ensureElectronic(e: { name: string; kind: (typeof ElectronicKind)[keyof typeof ElectronicKind]; brandName?: string }) {
		const found = await prisma.electronic.findFirst({
			where: { userId: user.id, name: e.name },
		});
		if (found) return found;
		let brandConnect = {};
		if (e.brandName) {
			const brand = await ensureBrand(e.brandName, "inElectronics");
			brandConnect = { brandName: e.brandName, brandId: brand.id };
		}
		return prisma.electronic.create({
			data: {
				name: e.name,
				kind: e.kind,
				order: (electronicRank = electronicRank.genNext()).toString(),
				userId: user.id,
				...brandConnect,
			},
		});
	}
	const charger = await ensureElectronic({
		name: "Phone Charger",
		kind: ElectronicKind.Cable,
		brandName: "Anker",
	});
	const ipad = await ensureElectronic({
		name: "iPad",
		kind: ElectronicKind.Device,
		brandName: "Apple",
	});
	// The charger goes with the iPad: one set, each kept in its own place.
	const ipadItem = await prisma.item.findUniqueOrThrow({ where: { electronicId: ipad.id } });
	const setId = ipadItem.setId ?? (await prisma.itemSet.create({ data: { userId: user.id } })).id;
	await prisma.item.updateMany({ where: { electronicId: { in: [ipad.id, charger.id] } }, data: { setId } });

	// ——— Documents catalog ———
	let documentRank = LexoRank.middle();
	async function ensureDocument(name: string) {
		const found = await prisma.document.findFirst({
			where: { userId: user.id, name },
		});
		return (
			found ??
			(await prisma.document.create({
				data: {
					name,
					order: (documentRank = documentRank.genNext()).toString(),
					userId: user.id,
				},
			}))
		);
	}
	await ensureDocument("Passport");
	await ensureDocument("Insurance card");

	const hoodie = await ensureClothing({
		brandName: "Uniqlo",
		typeName: "Hoodie",
		color: "Black",
	});
	const tee = await ensureClothing({
		brandName: "Uniqlo",
		typeName: "T-Shirt",
		color: "White",
	});
	const jeans = await ensureClothing({
		brandName: "Levi's",
		typeName: "Jeans",
		color: "Blue",
	});
	await ensureClothing({
		brandName: "Uniqlo",
		typeName: "Chinos",
		color: "Beige",
	});
	// A 2nd Chinos so the wardrobe + trip closet panel have same-type items whose
	// manual order can be reordered and verified (Chinos avoids the count assertions
	// other specs make on Hoodie/T-Shirt/Jeans).
	await ensureClothing({
		brandName: "Uniqlo",
		typeName: "Chinos",
		color: "Gray",
	});
	const socks = await ensureClothing({
		brandName: "Nike",
		typeName: "Socks",
		color: "White",
		quantity: 12,
	});
	// Everything durable starts stored at Home. Holdings say where things are;
	// bathroom consumables and towels are placed per unit instead.
	const home = await prisma.place.findFirstOrThrow({ where: { userId: user.id }, orderBy: { order: "asc" } });
	const unplaced = await prisma.item.findMany({
		where: {
			userId: user.id,
			holdings: { none: {} },
			nature: ItemNature.Durable,
		},
		select: {
			id: true,
			clothing: { select: { quantity: true } },
			electronic: { select: { quantity: true } },
			gear: { select: { quantity: true } },
			furniture: { select: { quantity: true } },
			luggage: { select: { quantity: true } },
			container: { select: { quantity: true } },
		},
	});
	await prisma.holding.createMany({
		data: unplaced.map((item) => ({
			itemId: item.id,
			placeId: home.id,
			quantity: (item.clothing ?? item.electronic ?? item.gear ?? item.furniture ?? item.luggage ?? item.container)?.quantity ?? 1,
		})),
	});
	await prisma.itemUnit.updateMany({ where: { userId: user.id, placeId: null }, data: { placeId: home.id } });
	console.log("seeded catalog");

	// Reset display prefs to defaults on every (re)seed so e2e runs are deterministic
	// — without this, a tile-style/calendar test's change persists across the
	// per-test reset (which keeps the settings row) and breaks later text assertions.
	await prisma.userSettings.upsert({
		where: { userId: user.id },
		update: {
			defaultProvisionView: "List",
			tileStyle: "Cards",
			volumeUnit: "Milliliters",
		},
		create: { userId: user.id },
	});

	const existingOutfit = await prisma.outfit.findFirst({
		where: { userId: user.id, name: "Casual Day" },
	});
	if (!existingOutfit) {
		let oi = LexoRank.middle();
		await prisma.outfit.create({
			data: {
				name: "Casual Day",
				order: LexoRank.middle().toString(),
				userId: user.id,
				items: {
					create: [
						{ clothingId: tee.id, order: (oi = oi.genNext()).toString() },
						{ clothingId: jeans.id, order: (oi = oi.genNext()).toString() },
					],
				},
			},
		});
	}

	// Trip + a couple of provisions so the boards have draggable data.
	let trip = await prisma.trip.findFirst({
		where: { userId: user.id, name: "Test Trip" },
	});
	if (!trip) {
		trip = await prisma.trip.create({
			data: {
				name: "Test Trip",
				start: new Date("2026-07-01T00:00:00Z"),
				end: new Date("2026-07-07T00:00:00Z"),
				userId: user.id,
			},
		});
	}
	const provisionCount = await prisma.clothingProvision.count({
		where: { tripId: trip.id },
	});
	if (provisionCount === 0) {
		// The board derives day buckets with date-fns eachDayOfInterval (local
		// midnight) and sends that exact instant when creating/moving provisions, so
		// store the seed's day-placements at the same local-midnight value rather than
		// the raw UTC trip.start — otherwise day-scoped queries (e.g. the day's last
		// entry rank) wouldn't match these rows.
		const day0 = startOfDay(trip.start);
		let dr = LexoRank.middle();
		await prisma.clothingProvision.createMany({
			data: [
				{
					tripId: trip.id,
					clothingId: hoodie.id,
					section: ProvisionSection.Day,
					day: day0,
					dayOrder: (dr = dr.genNext()).toString(),
				},
				{
					tripId: trip.id,
					clothingId: tee.id,
					section: ProvisionSection.Day,
					day: day0,
					dayOrder: (dr = dr.genNext()).toString(),
				},
				{
					tripId: trip.id,
					clothingId: socks.id,
					section: ProvisionSection.Universal,
					day: null,
					dayOrder: LexoRank.middle().toString(),
				},
			],
		});

		// A couple of polymorphic Essentials provisions so the essentials board has
		// draggable data: the over-100mL Shampoo variant (Bathroom) + the iPad charger
		// (Electronic). FKs are built via the shared resolver's `essentialItemFk`.
		let er = LexoRank.middle();
		await prisma.essentialProvision.create({
			data: {
				tripId: trip.id,
				section: ProvisionSection.Universal,
				day: null,
				dayOrder: (er = er.genNext()).toString(),
				...essentialItemFk("Bathroom", shampooFull.id),
			},
		});
		await prisma.essentialProvision.create({
			data: {
				tripId: trip.id,
				section: ProvisionSection.Universal,
				day: null,
				dayOrder: (er = er.genNext()).toString(),
				...essentialItemFk("Electronic", charger.id),
			},
		});

		// Provision a container + two suitcases (one carry-on, one checked) so those
		// boards have cards to pack into. The over-100mL Shampoo gets packed directly
		// into the carry-on (containerless) to exercise the liquids-compliance flow.
		const cube = await prisma.container.findFirst({
			where: { userId: user.id, name: "Packing Cube" },
		});
		const carryOn = await prisma.luggage.findFirst({
			where: { userId: user.id, name: "Carry-on" },
		});
		if (cube) {
			await prisma.containerProvision.create({
				data: {
					tripId: trip.id,
					containerId: cube.id,
					tripOrder: LexoRank.middle().toString(),
				},
			});
		}
		let luggageRank = LexoRank.middle();
		if (carryOn) {
			// Carry-on starts empty (a clean drag target for the packing flows); the
			// liquids-compliance flow packs into it at test/use time.
			await prisma.luggageProvision.create({
				data: {
					tripId: trip.id,
					luggageId: carryOn.id,
					kind: LuggageKind.CarryOn,
					tripOrder: (luggageRank = luggageRank.genNext()).toString(),
				},
			});
		}
		// Weekender Duffel stays unprovisioned — available to add on the luggage board.
	}

	// Demo the per-trip "bringing" override: of the 12 owned White Nike Socks,
	// only 6 are coming on this trip (absent rows default to bring-all = quantity).
	await prisma.tripClothingBring.upsert({
		where: { tripId_clothingId: { tripId: trip.id, clothingId: socks.id } },
		update: { bringing: 6 },
		create: { tripId: trip.id, clothingId: socks.id, bringing: 6 },
	});
	console.log("seeded outfit + settings + trip + provisions");
}

// Auto-run only when invoked directly (e.g. `prisma db seed`), not when imported
// (the path separator guards against matching e.g. reset-and-seed.ts).
if (process.argv[1] && /[/\\]seed\.ts$/.test(process.argv[1])) {
	runSeed()
		.then(() => process.exit(0))
		.catch((e) => {
			console.error(e);
			process.exit(1);
		});
}
