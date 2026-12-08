-- DropIndex
DROP INDEX "clothes_user_id_brand_name_brand_line_color_type_name_modifier_key";

-- AlterTable
ALTER TABLE "clothes" ADD COLUMN "color_hex" TEXT;
ALTER TABLE "clothes" ADD COLUMN "color_name" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "clothes_user_id_brand_name_brand_line_color_color_name_type_name_modifier_key" ON "clothes"("user_id", "brand_name", "brand_line", "color", "color_name", "type_name", "modifier");

ALTER TABLE "clothes" ADD COLUMN "notes" TEXT;
ALTER TABLE "clothes" ADD COLUMN "size" TEXT;

-- American spelling for the gray families.
UPDATE "clothes" SET "color" = replace("color", 'Grey', 'Gray') WHERE "color" LIKE '%Grey%';

-- Each clothing type's sizing scale, seeded from its name.
ALTER TABLE "clothing_types" ADD COLUMN "size_system" TEXT NOT NULL DEFAULT 'Letter';
UPDATE "clothing_types" SET "size_system" = 'WaistInseam' WHERE lower("name") IN ('chinos', 'jeans', 'pants', 'trousers', 'dress pants', 'slacks');
UPDATE "clothing_types" SET "size_system" = 'Shoe' WHERE lower("name") LIKE '%shoe%' OR lower("name") LIKE '%sneaker%' OR lower("name") LIKE '%boot%' OR lower("name") IN ('sandals', 'loafers', 'slides');
UPDATE "clothing_types" SET "size_system" = 'OneSize' WHERE lower("name") IN ('tie', 'belt', 'hat', 'cap', 'beanie', 'scarf');
ALTER TABLE "clothes" ADD COLUMN "acquired_at" DATETIME;

-- CreateTable
CREATE TABLE "clothing_orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clothing_id" TEXT NOT NULL,
    "retailer" TEXT NOT NULL,
    "order_number" TEXT,
    "ordered_at" DATETIME,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_price_cents" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    CONSTRAINT "clothing_orders_clothing_id_fkey" FOREIGN KEY ("clothing_id") REFERENCES "clothes" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "clothing_orders_clothing_id_idx" ON "clothing_orders"("clothing_id");

-- AlterTable
ALTER TABLE "clothes" ADD COLUMN "in_storage" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "clothes" ADD COLUMN "inseam" REAL;

-- AlterTable
ALTER TABLE "clothing_orders" ADD COLUMN "list_price_cents" INTEGER;
