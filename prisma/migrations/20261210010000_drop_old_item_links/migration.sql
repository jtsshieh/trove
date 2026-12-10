-- Home's parts, Bathroom's goes-with and Electronics' links now live as attached
-- items and sets (20261210000000_item_links); drop the old columns and table.

DROP TABLE "electronic_links";

-- The registry triggers go with their tables; drop them first and put them back after.
DROP TRIGGER "items_after_bathroom_products";
DROP TRIGGER "items_after_furniture";

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_bathroom_products" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "line" TEXT,
    "scent" TEXT,
    "form" TEXT,
    "notes" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "type_name" TEXT,
    "type_id" TEXT,
    "brand_name" TEXT,
    "brand_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    "size_unit" TEXT,
    CONSTRAINT "bathroom_products_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "bathroom_types" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_products_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_products_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_bathroom_products" ("archived_at", "brand_id", "brand_name", "form", "id", "line", "name", "notes", "order", "scent", "size_unit", "type_id", "type_name", "user_id") SELECT "archived_at", "brand_id", "brand_name", "form", "id", "line", "name", "notes", "order", "scent", "size_unit", "type_id", "type_name", "user_id" FROM "bathroom_products";
DROP TABLE "bathroom_products";
ALTER TABLE "new_bathroom_products" RENAME TO "bathroom_products";
CREATE UNIQUE INDEX "bathroom_products_user_id_brand_name_line_name_scent_key" ON "bathroom_products"("user_id", "brand_name", "line", "name", "scent");
CREATE TABLE "new_furniture" (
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
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "furniture_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_furniture" ("acquired_at", "archived_at", "brand_name", "color", "id", "kind", "line", "model", "name", "notes", "order", "quantity", "size", "user_id") SELECT "acquired_at", "archived_at", "brand_name", "color", "id", "kind", "line", "model", "name", "notes", "order", "quantity", "size", "user_id" FROM "furniture";
DROP TABLE "furniture";
ALTER TABLE "new_furniture" RENAME TO "furniture";
CREATE INDEX "furniture_user_id_idx" ON "furniture"("user_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

CREATE TRIGGER "items_after_bathroom_products" AFTER INSERT ON "bathroom_products" BEGIN
  INSERT INTO "items" ("id", "domain", "bathroom_product_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'BathroomProduct', NEW."id", NEW."user_id");
END;
CREATE TRIGGER "items_after_furniture" AFTER INSERT ON "furniture" BEGIN
  INSERT INTO "items" ("id", "domain", "furniture_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'Furniture', NEW."id", NEW."user_id");
END;
