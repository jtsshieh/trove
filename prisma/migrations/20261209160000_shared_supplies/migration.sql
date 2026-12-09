-- Supplies move from Bathroom into the shared item layer, so any item (a screen
-- protector, an air filter) can be bought in batches and used up unit by unit.
-- Ids are kept, so trips, orders and history keep pointing at the same rows.

PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

-- How each item is tracked; Bathroom's natures carry over (an appliance is durable).
ALTER TABLE "items" ADD COLUMN "nature" TEXT NOT NULL DEFAULT 'Durable';
UPDATE "items" SET "nature" = (
  SELECT CASE p."nature" WHEN 'Appliance' THEN 'Durable' ELSE p."nature" END
  FROM "bathroom_products" p WHERE p."id" = "items"."bathroom_product_id"
) WHERE "bathroom_product_id" IS NOT NULL;
ALTER TABLE "bathroom_products" DROP COLUMN "nature";

-- Sizes belong to the item, not the bathroom product.
CREATE TABLE "item_variants" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT,
    "capacity_ml" REAL,
    "weight_g" REAL,
    "count" INTEGER,
    "image_key" TEXT,
    "is_refill" BOOLEAN NOT NULL DEFAULT false,
    "order" TEXT NOT NULL DEFAULT '',
    "item_id" TEXT NOT NULL,
    CONSTRAINT "item_variants_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "item_variants" ("id", "label", "capacity_ml", "weight_g", "count", "image_key", "is_refill", "order", "item_id")
SELECT v."id", v."label", v."capacity_ml", v."weight_g", v."count", v."image_key", v."is_refill", v."order", i."id"
FROM "bathroom_variants" v JOIN "items" i ON i."bathroom_product_id" = v."product_id";
CREATE INDEX "item_variants_item_id_idx" ON "item_variants"("item_id");

CREATE TABLE "item_batches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "quantity" INTEGER NOT NULL,
    "acquired_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retailer" TEXT,
    "order_number" TEXT,
    "unit_price_cents" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "variant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "item_batches_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "item_variants" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_batches_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "item_batches" ("id", "quantity", "acquired_at", "retailer", "order_number", "unit_price_cents", "currency", "variant_id", "user_id")
SELECT "id", "quantity", "acquired_at", "retailer", "order_number", "unit_price_cents", "currency", "variant_id", "user_id" FROM "bathroom_batches";
CREATE INDEX "item_batches_variant_id_acquired_at_idx" ON "item_batches"("variant_id", "acquired_at");

CREATE TABLE "item_units" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "state" TEXT NOT NULL DEFAULT 'InStock',
    "checked_out_at" DATETIME,
    "opened_at" DATETIME,
    "ended_at" DATETIME,
    "variant_id" TEXT NOT NULL,
    "batch_id" TEXT,
    "place_id" TEXT,
    "trip_id" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "item_units_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "item_variants" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_units_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "item_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "item_units_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "item_units_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "item_units_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "item_units" ("id", "state", "checked_out_at", "opened_at", "ended_at", "variant_id", "batch_id", "place_id", "trip_id", "user_id")
SELECT "id", "state", "checked_out_at", "opened_at", "ended_at", "variant_id", "batch_id", "place_id", "trip_id", "user_id" FROM "bathroom_units";
CREATE INDEX "item_units_variant_id_state_idx" ON "item_units"("variant_id", "state");

-- Trip essentials point at the shared sizes and units.
CREATE TABLE "new_essential_provisions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "section" TEXT NOT NULL DEFAULT 'Universal',
    "day" DATETIME,
    "day_order" TEXT NOT NULL,
    "packed" BOOLEAN NOT NULL DEFAULT false,
    "container_order" TEXT,
    "trip_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "variant_id" TEXT,
    "electronic_id" TEXT,
    "document_id" TEXT,
    "gear_id" TEXT,
    "unit_id" TEXT,
    "container_provision_id" TEXT,
    "containerless" BOOLEAN NOT NULL DEFAULT false,
    "luggage_provision_id" TEXT,
    "luggage_order" TEXT,
    "trip_essential_group_id" TEXT,
    CONSTRAINT "essential_provisions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "item_variants" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_gear_id_fkey" FOREIGN KEY ("gear_id") REFERENCES "gear" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "item_units" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_container_provision_id_fkey" FOREIGN KEY ("container_provision_id") REFERENCES "container_provisions" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_luggage_provision_id_fkey" FOREIGN KEY ("luggage_provision_id") REFERENCES "luggage_provisions" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_trip_essential_group_id_fkey" FOREIGN KEY ("trip_essential_group_id") REFERENCES "trip_essential_groups" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_essential_provisions" ("id", "section", "day", "day_order", "packed", "container_order", "trip_id", "kind", "variant_id", "electronic_id", "document_id", "gear_id", "unit_id", "container_provision_id", "containerless", "luggage_provision_id", "luggage_order", "trip_essential_group_id")
SELECT "id", "section", "day", "day_order", "packed", "container_order", "trip_id", "kind", "bathroom_variant_id", "electronic_id", "document_id", "gear_id", "bathroom_unit_id", "container_provision_id", "containerless", "luggage_provision_id", "luggage_order", "trip_essential_group_id" FROM "essential_provisions";
DROP TABLE "essential_provisions";
ALTER TABLE "new_essential_provisions" RENAME TO "essential_provisions";
CREATE INDEX "essential_provisions_trip_id_section_day_idx" ON "essential_provisions"("trip_id", "section", "day");

CREATE TABLE "new_essential_group_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "variant_id" TEXT,
    "electronic_id" TEXT,
    "document_id" TEXT,
    "gear_id" TEXT,
    CONSTRAINT "essential_group_items_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "essential_groups" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "item_variants" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_gear_id_fkey" FOREIGN KEY ("gear_id") REFERENCES "gear" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_essential_group_items" ("id", "order", "group_id", "kind", "variant_id", "electronic_id", "document_id", "gear_id")
SELECT "id", "order", "group_id", "kind", "bathroom_variant_id", "electronic_id", "document_id", "gear_id" FROM "essential_group_items";
DROP TABLE "essential_group_items";
ALTER TABLE "new_essential_group_items" RENAME TO "essential_group_items";

DROP TABLE "bathroom_units";
DROP TABLE "bathroom_batches";
DROP TABLE "bathroom_variants";

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
