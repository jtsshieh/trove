-- Places replace the "in long-term storage" flag: every user starts with Home,
-- Storage and Dorm; stored items move to Storage, and every other durable item
-- (bathroom appliances and launderables, not consumables) starts at Home, as
-- does every bathroom unit, so stock can be counted per place.

-- CreateTable
CREATE TABLE "places" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "places_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "places_user_id_name_key" ON "places"("user_id", "name");

-- Every user starts with Home, Storage and Dorm.
INSERT INTO "places" ("id", "name", "order", "user_id") SELECT 'c' || lower(hex(randomblob(12))), 'Home', '0|hzzzzz:', "id" FROM "users";
INSERT INTO "places" ("id", "name", "order", "user_id") SELECT 'c' || lower(hex(randomblob(12))), 'Storage', '0|i00007:', "id" FROM "users";
INSERT INTO "places" ("id", "name", "order", "user_id") SELECT 'c' || lower(hex(randomblob(12))), 'Dorm', '0|i0000f:', "id" FROM "users";

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_bathroom_products" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "line" TEXT,
    "scent" TEXT,
    "nature" TEXT NOT NULL DEFAULT 'Consumable',
    "form" TEXT,
    "notes" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "type_name" TEXT,
    "type_id" TEXT,
    "brand_name" TEXT,
    "brand_id" TEXT,
    "place_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "bathroom_products_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "bathroom_types" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_products_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_products_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_products_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_bathroom_products" ("brand_id", "brand_name", "form", "id", "line", "name", "nature", "notes", "order", "scent", "type_id", "type_name", "user_id", "place_id") SELECT "brand_id", "brand_name", "form", "id", "line", "name", "nature", "notes", "order", "scent", "type_id", "type_name", "user_id", (SELECT "id" FROM "places" WHERE "places"."user_id" = t."user_id" AND "places"."name" = CASE WHEN t."nature" = 'Consumable' THEN NULL ELSE 'Home' END) FROM "bathroom_products" t;
DROP TABLE "bathroom_products";
ALTER TABLE "new_bathroom_products" RENAME TO "bathroom_products";
CREATE UNIQUE INDEX "bathroom_products_user_id_brand_name_line_name_scent_key" ON "bathroom_products"("user_id", "brand_name", "line", "name", "scent");
CREATE TABLE "new_bathroom_units" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "state" TEXT NOT NULL DEFAULT 'InStock',
    "checked_out_at" DATETIME,
    "ended_at" DATETIME,
    "variant_id" TEXT NOT NULL,
    "batch_id" TEXT,
    "place_id" TEXT,
    "trip_id" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "bathroom_units_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "bathroom_variants" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "bathroom_units_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "bathroom_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_units_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_units_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_units_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_bathroom_units" ("batch_id", "checked_out_at", "ended_at", "id", "state", "trip_id", "user_id", "variant_id", "place_id") SELECT "batch_id", "checked_out_at", "ended_at", "id", "state", "trip_id", "user_id", "variant_id", (SELECT "id" FROM "places" WHERE "places"."user_id" = t."user_id" AND "places"."name" = 'Home') FROM "bathroom_units" t;
DROP TABLE "bathroom_units";
ALTER TABLE "new_bathroom_units" RENAME TO "bathroom_units";
CREATE INDEX "bathroom_units_variant_id_state_idx" ON "bathroom_units"("variant_id", "state");
CREATE TABLE "new_clothes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "brand_name" TEXT NOT NULL,
    "brand_id" TEXT NOT NULL,
    "brand_line" TEXT,
    "color" TEXT NOT NULL,
    "color_name" TEXT,
    "color_hex" TEXT,
    "size" TEXT,
    "inseam" REAL,
    "notes" TEXT,
    "acquired_at" DATETIME,
    "modifier" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "type_name" TEXT NOT NULL,
    "type_id" TEXT NOT NULL,
    "order" TEXT NOT NULL DEFAULT '',
    "place_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "clothes_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "clothes_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "clothing_types" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "clothes_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "clothes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_clothes" ("acquired_at", "brand_id", "brand_line", "brand_name", "color", "color_hex", "color_name", "id", "inseam", "modifier", "notes", "order", "quantity", "size", "type_id", "type_name", "user_id", "place_id") SELECT "acquired_at", "brand_id", "brand_line", "brand_name", "color", "color_hex", "color_name", "id", "inseam", "modifier", "notes", "order", "quantity", "size", "type_id", "type_name", "user_id", (SELECT "id" FROM "places" WHERE "places"."user_id" = t."user_id" AND "places"."name" = CASE WHEN t."in_storage" THEN 'Storage' ELSE 'Home' END) FROM "clothes" t;
DROP TABLE "clothes";
ALTER TABLE "new_clothes" RENAME TO "clothes";
CREATE UNIQUE INDEX "clothes_user_id_brand_name_brand_line_color_color_name_type_name_modifier_key" ON "clothes"("user_id", "brand_name", "brand_line", "color", "color_name", "type_name", "modifier");
CREATE TABLE "new_containers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "place_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "containers_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "containers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_containers" ("id", "name", "order", "quantity", "type", "user_id", "place_id") SELECT "id", "name", "order", "quantity", "type", "user_id", (SELECT "id" FROM "places" WHERE "places"."user_id" = t."user_id" AND "places"."name" = 'Home') FROM "containers" t;
DROP TABLE "containers";
ALTER TABLE "new_containers" RENAME TO "containers";
CREATE TABLE "new_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "order" TEXT NOT NULL DEFAULT '',
    "place_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "documents_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "documents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_documents" ("id", "name", "order", "user_id", "place_id") SELECT "id", "name", "order", "user_id", (SELECT "id" FROM "places" WHERE "places"."user_id" = t."user_id" AND "places"."name" = 'Home') FROM "documents" t;
DROP TABLE "documents";
ALTER TABLE "new_documents" RENAME TO "documents";
CREATE INDEX "documents_user_id_idx" ON "documents"("user_id");
CREATE TABLE "new_electronics" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "line" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'Accessory',
    "brand_name" TEXT,
    "brand_id" TEXT,
    "model" TEXT,
    "color" TEXT,
    "serial_number" TEXT,
    "acquired_at" DATETIME,
    "wattage" REAL,
    "capacity_mah" INTEGER,
    "capacity_wh" REAL,
    "connector_a" TEXT,
    "connector_b" TEXT,
    "length_m" REAL,
    "storage_gb" INTEGER,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "place_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "electronics_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "electronics_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "electronics_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_electronics" ("acquired_at", "brand_id", "brand_name", "capacity_mah", "capacity_wh", "color", "connector_a", "connector_b", "id", "kind", "length_m", "line", "model", "name", "notes", "order", "quantity", "serial_number", "storage_gb", "user_id", "wattage", "place_id") SELECT "acquired_at", "brand_id", "brand_name", "capacity_mah", "capacity_wh", "color", "connector_a", "connector_b", "id", "kind", "length_m", "line", "model", "name", "notes", "order", "quantity", "serial_number", "storage_gb", "user_id", "wattage", (SELECT "id" FROM "places" WHERE "places"."user_id" = t."user_id" AND "places"."name" = CASE WHEN t."in_storage" THEN 'Storage' ELSE 'Home' END) FROM "electronics" t;
DROP TABLE "electronics";
ALTER TABLE "new_electronics" RENAME TO "electronics";
CREATE INDEX "electronics_user_id_idx" ON "electronics"("user_id");
CREATE TABLE "new_gear" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "line" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'Other',
    "brand_name" TEXT,
    "model" TEXT,
    "color" TEXT,
    "size" TEXT,
    "acquired_at" DATETIME,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "place_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "gear_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "gear_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_gear" ("acquired_at", "brand_name", "color", "id", "kind", "line", "model", "name", "notes", "order", "quantity", "size", "user_id", "place_id") SELECT "acquired_at", "brand_name", "color", "id", "kind", "line", "model", "name", "notes", "order", "quantity", "size", "user_id", (SELECT "id" FROM "places" WHERE "places"."user_id" = t."user_id" AND "places"."name" = CASE WHEN t."in_storage" THEN 'Storage' ELSE 'Home' END) FROM "gear" t;
DROP TABLE "gear";
ALTER TABLE "new_gear" RENAME TO "gear";
CREATE INDEX "gear_user_id_idx" ON "gear"("user_id");
CREATE TABLE "new_luggage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "place_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "luggage_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "luggage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_luggage" ("id", "name", "order", "quantity", "user_id", "place_id") SELECT "id", "name", "order", "quantity", "user_id", (SELECT "id" FROM "places" WHERE "places"."user_id" = t."user_id" AND "places"."name" = 'Home') FROM "luggage" t;
DROP TABLE "luggage";
ALTER TABLE "new_luggage" RENAME TO "luggage";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

