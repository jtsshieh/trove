-- Where an item is lives only in holdings now; drop each section's own place.

-- The sections' item-registry triggers go with their tables; drop them first and put them back after.
DROP TRIGGER "items_after_clothes";
DROP TRIGGER "items_after_electronics";
DROP TRIGGER "items_after_gear";
DROP TRIGGER "items_after_luggage";
DROP TRIGGER "items_after_containers";
DROP TRIGGER "items_after_documents";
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
    "nature" TEXT NOT NULL DEFAULT 'Consumable',
    "form" TEXT,
    "notes" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "type_name" TEXT,
    "type_id" TEXT,
    "brand_name" TEXT,
    "brand_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    "for_id" TEXT,
    CONSTRAINT "bathroom_products_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "bathroom_types" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_products_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_products_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "bathroom_products_for_id_fkey" FOREIGN KEY ("for_id") REFERENCES "bathroom_products" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_bathroom_products" ("archived_at", "brand_id", "brand_name", "for_id", "form", "id", "line", "name", "nature", "notes", "order", "scent", "type_id", "type_name", "user_id") SELECT "archived_at", "brand_id", "brand_name", "for_id", "form", "id", "line", "name", "nature", "notes", "order", "scent", "type_id", "type_name", "user_id" FROM "bathroom_products";
DROP TABLE "bathroom_products";
ALTER TABLE "new_bathroom_products" RENAME TO "bathroom_products";
CREATE UNIQUE INDEX "bathroom_products_user_id_brand_name_line_name_scent_key" ON "bathroom_products"("user_id", "brand_name", "line", "name", "scent");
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
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "clothes_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "clothes_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "clothing_types" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "clothes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_clothes" ("acquired_at", "archived_at", "brand_id", "brand_line", "brand_name", "color", "color_hex", "color_name", "id", "inseam", "modifier", "notes", "order", "quantity", "size", "type_id", "type_name", "user_id") SELECT "acquired_at", "archived_at", "brand_id", "brand_line", "brand_name", "color", "color_hex", "color_name", "id", "inseam", "modifier", "notes", "order", "quantity", "size", "type_id", "type_name", "user_id" FROM "clothes";
DROP TABLE "clothes";
ALTER TABLE "new_clothes" RENAME TO "clothes";
CREATE UNIQUE INDEX "clothes_user_id_brand_name_brand_line_color_color_name_type_name_modifier_key" ON "clothes"("user_id", "brand_name", "brand_line", "color", "color_name", "type_name", "modifier");
CREATE TABLE "new_containers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "line" TEXT,
    "brand_name" TEXT,
    "color" TEXT,
    "type" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "containers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_containers" ("archived_at", "brand_name", "color", "id", "line", "name", "order", "quantity", "type", "user_id") SELECT "archived_at", "brand_name", "color", "id", "line", "name", "order", "quantity", "type", "user_id" FROM "containers";
DROP TABLE "containers";
ALTER TABLE "new_containers" RENAME TO "containers";
CREATE TABLE "new_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "order" TEXT NOT NULL DEFAULT '',
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "documents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_documents" ("archived_at", "id", "name", "order", "user_id") SELECT "archived_at", "id", "name", "order", "user_id" FROM "documents";
DROP TABLE "documents";
ALTER TABLE "new_documents" RENAME TO "documents";
CREATE INDEX "documents_user_id_idx" ON "documents"("user_id");
CREATE TABLE "new_electronics" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "line" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'Accessory',
    "device_type" TEXT,
    "brand_name" TEXT,
    "brand_id" TEXT,
    "model" TEXT,
    "color" TEXT,
    "acquired_at" DATETIME,
    "wattage" REAL,
    "capacity_mah" INTEGER,
    "capacity_wh" REAL,
    "connector_a" TEXT,
    "connector_b" TEXT,
    "length_m" REAL,
    "storage_gb" INTEGER,
    "chip" TEXT,
    "ram_gb" INTEGER,
    "screen_in" REAL,
    "year" INTEGER,
    "case_mm" INTEGER,
    "cellular" BOOLEAN,
    "print_tech" TEXT,
    "ink" TEXT,
    "features" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "electronics_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "electronics_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_electronics" ("acquired_at", "archived_at", "brand_id", "brand_name", "capacity_mah", "capacity_wh", "case_mm", "cellular", "chip", "color", "connector_a", "connector_b", "device_type", "features", "id", "ink", "kind", "length_m", "line", "model", "name", "notes", "order", "print_tech", "quantity", "ram_gb", "screen_in", "storage_gb", "user_id", "wattage", "year") SELECT "acquired_at", "archived_at", "brand_id", "brand_name", "capacity_mah", "capacity_wh", "case_mm", "cellular", "chip", "color", "connector_a", "connector_b", "device_type", "features", "id", "ink", "kind", "length_m", "line", "model", "name", "notes", "order", "print_tech", "quantity", "ram_gb", "screen_in", "storage_gb", "user_id", "wattage", "year" FROM "electronics";
DROP TABLE "electronics";
ALTER TABLE "new_electronics" RENAME TO "electronics";
CREATE INDEX "electronics_user_id_idx" ON "electronics"("user_id");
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
    "for_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "furniture_for_id_fkey" FOREIGN KEY ("for_id") REFERENCES "furniture" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "furniture_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_furniture" ("acquired_at", "archived_at", "brand_name", "color", "for_id", "id", "kind", "line", "model", "name", "notes", "order", "quantity", "size", "user_id") SELECT "acquired_at", "archived_at", "brand_name", "color", "for_id", "id", "kind", "line", "model", "name", "notes", "order", "quantity", "size", "user_id" FROM "furniture";
DROP TABLE "furniture";
ALTER TABLE "new_furniture" RENAME TO "furniture";
CREATE INDEX "furniture_user_id_idx" ON "furniture"("user_id");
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
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "gear_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_gear" ("acquired_at", "archived_at", "brand_name", "color", "id", "kind", "line", "model", "name", "notes", "order", "quantity", "size", "user_id") SELECT "acquired_at", "archived_at", "brand_name", "color", "id", "kind", "line", "model", "name", "notes", "order", "quantity", "size", "user_id" FROM "gear";
DROP TABLE "gear";
ALTER TABLE "new_gear" RENAME TO "gear";
CREATE INDEX "gear_user_id_idx" ON "gear"("user_id");
CREATE TABLE "new_luggage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "line" TEXT,
    "brand_name" TEXT,
    "color" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "luggage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_luggage" ("archived_at", "brand_name", "color", "id", "line", "name", "order", "quantity", "user_id") SELECT "archived_at", "brand_name", "color", "id", "line", "name", "order", "quantity", "user_id" FROM "luggage";
DROP TABLE "luggage";
ALTER TABLE "new_luggage" RENAME TO "luggage";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


-- Put the registry triggers back.
CREATE TRIGGER "items_after_clothes" AFTER INSERT ON "clothes" BEGIN
  INSERT INTO "items" ("id", "domain", "clothing_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'Clothing', NEW."id", NEW."user_id");
END;
CREATE TRIGGER "items_after_electronics" AFTER INSERT ON "electronics" BEGIN
  INSERT INTO "items" ("id", "domain", "electronic_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'Electronic', NEW."id", NEW."user_id");
END;
CREATE TRIGGER "items_after_gear" AFTER INSERT ON "gear" BEGIN
  INSERT INTO "items" ("id", "domain", "gear_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'Gear', NEW."id", NEW."user_id");
END;
CREATE TRIGGER "items_after_luggage" AFTER INSERT ON "luggage" BEGIN
  INSERT INTO "items" ("id", "domain", "luggage_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'Luggage', NEW."id", NEW."user_id");
END;
CREATE TRIGGER "items_after_containers" AFTER INSERT ON "containers" BEGIN
  INSERT INTO "items" ("id", "domain", "container_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'Container', NEW."id", NEW."user_id");
END;
CREATE TRIGGER "items_after_documents" AFTER INSERT ON "documents" BEGIN
  INSERT INTO "items" ("id", "domain", "document_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'Document', NEW."id", NEW."user_id");
END;
CREATE TRIGGER "items_after_bathroom_products" AFTER INSERT ON "bathroom_products" BEGIN
  INSERT INTO "items" ("id", "domain", "bathroom_product_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'BathroomProduct', NEW."id", NEW."user_id");
END;
CREATE TRIGGER "items_after_furniture" AFTER INSERT ON "furniture" BEGIN
  INSERT INTO "items" ("id", "domain", "furniture_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'Furniture', NEW."id", NEW."user_id");
END;
