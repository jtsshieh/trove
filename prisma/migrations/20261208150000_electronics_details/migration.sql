-- AlterTable
ALTER TABLE "electronics" ADD COLUMN "line" TEXT;
ALTER TABLE "electronics" ADD COLUMN "color" TEXT;
ALTER TABLE "electronics" ADD COLUMN "in_storage" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "electronics" ADD COLUMN "wattage" REAL;
ALTER TABLE "electronics" ADD COLUMN "capacity_mah" INTEGER;
ALTER TABLE "electronics" ADD COLUMN "capacity_wh" REAL;
ALTER TABLE "electronics" ADD COLUMN "connector_a" TEXT;
ALTER TABLE "electronics" ADD COLUMN "connector_b" TEXT;
ALTER TABLE "electronics" ADD COLUMN "length_m" REAL;
ALTER TABLE "electronics" ADD COLUMN "storage_gb" INTEGER;

-- Chargers get a kind of their own; sort existing items into it and Cable by name.
UPDATE "electronics" SET "kind" = 'Charger' WHERE "kind" = 'Accessory' AND (lower("name") LIKE '%charger%' OR lower("name") LIKE '%power adapter%');
UPDATE "electronics" SET "kind" = 'Cable' WHERE "kind" = 'Accessory' AND lower("name") LIKE '%cable%';

-- CreateTable
CREATE TABLE "electronic_ports" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "electronic_id" TEXT NOT NULL,
    "connector" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "position" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "electronic_ports_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "electronic_ports_electronic_id_idx" ON "electronic_ports"("electronic_id");

-- CreateTable
CREATE TABLE "electronic_orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "electronic_id" TEXT NOT NULL,
    "retailer" TEXT NOT NULL,
    "order_number" TEXT,
    "ordered_at" DATETIME,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_price_cents" INTEGER,
    "list_price_cents" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    CONSTRAINT "electronic_orders_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "electronic_orders_electronic_id_idx" ON "electronic_orders"("electronic_id");
