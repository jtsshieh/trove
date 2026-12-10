import type { Prisma } from "@/generated/prisma/client";
import { itemImagesInclude } from "@/lib/item-images";

/** What each app's tile needs of an item, so an order line can show it the way its app does. */
const logo = { brand: { select: { logoKey: true } } } as const;

export const clothingInclude = { ...itemImagesInclude, ...logo } as const satisfies Prisma.ClothingInclude;
export const electronicInclude = { ...itemImagesInclude, ...logo } as const satisfies Prisma.ElectronicInclude;
export const gearInclude = itemImagesInclude satisfies Prisma.GearInclude;
export const furnitureInclude = itemImagesInclude satisfies Prisma.FurnitureInclude;
export const containerInclude = itemImagesInclude satisfies Prisma.ContainerInclude;
export const bathroomProductInclude = { ...itemImagesInclude, ...logo } as const satisfies Prisma.BathroomProductInclude;

/** A batch is a purchase only when it names where it came from; the rest are stock added by hand. */
export const purchasedBatch = { OR: [{ retailer: { not: null } }, { orderNumber: { not: null } }] } satisfies Prisma.ItemBatchWhereInput;
