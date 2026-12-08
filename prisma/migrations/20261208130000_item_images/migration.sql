-- CreateTable
CREATE TABLE "item_images" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "label" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "clothing_id" TEXT,
    "luggage_id" TEXT,
    "container_id" TEXT,
    "electronic_id" TEXT,
    "bathroom_product_id" TEXT,
    CONSTRAINT "item_images_clothing_id_fkey" FOREIGN KEY ("clothing_id") REFERENCES "clothes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_luggage_id_fkey" FOREIGN KEY ("luggage_id") REFERENCES "luggage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_container_id_fkey" FOREIGN KEY ("container_id") REFERENCES "containers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_bathroom_product_id_fkey" FOREIGN KEY ("bathroom_product_id") REFERENCES "bathroom_products" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- Exactly one owner per photo.
    CHECK ((("clothing_id" IS NOT NULL) + ("luggage_id" IS NOT NULL) + ("container_id" IS NOT NULL) + ("electronic_id" IS NOT NULL) + ("bathroom_product_id" IS NOT NULL)) = 1)
);

-- Move each item's single photo into the new table as its primary (position 0).
INSERT INTO "item_images" ("id", "key", "position", "clothing_id") SELECT 'ic' || "id", "image_key", 0, "id" FROM "clothes" WHERE "image_key" IS NOT NULL;
INSERT INTO "item_images" ("id", "key", "position", "luggage_id") SELECT 'il' || "id", "image_key", 0, "id" FROM "luggage" WHERE "image_key" IS NOT NULL;
INSERT INTO "item_images" ("id", "key", "position", "container_id") SELECT 'ik' || "id", "image_key", 0, "id" FROM "containers" WHERE "image_key" IS NOT NULL;
INSERT INTO "item_images" ("id", "key", "position", "electronic_id") SELECT 'ie' || "id", "image_key", 0, "id" FROM "electronics" WHERE "image_key" IS NOT NULL;
INSERT INTO "item_images" ("id", "key", "position", "bathroom_product_id") SELECT 'ib' || "id", "image_key", 0, "id" FROM "bathroom_products" WHERE "image_key" IS NOT NULL;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_bathroom_products" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "nature" TEXT NOT NULL DEFAULT 'Consumable',
    "form" TEXT,
    "notes" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "type_name" TEXT,
    "type_id" TEXT,
    "brand_name" TEXT,
    "brand_id" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "bathroom_products_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "bathroom_types" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_products_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_products_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_bathroom_products" ("brand_id", "brand_name", "form", "id", "name", "nature", "notes", "order", "type_id", "type_name", "user_id") SELECT "brand_id", "brand_name", "form", "id", "name", "nature", "notes", "order", "type_id", "type_name", "user_id" FROM "bathroom_products";
DROP TABLE "bathroom_products";
ALTER TABLE "new_bathroom_products" RENAME TO "bathroom_products";
CREATE UNIQUE INDEX "bathroom_products_user_id_name_key" ON "bathroom_products"("user_id", "name");
CREATE TABLE "new_clothes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "brand_name" TEXT NOT NULL,
    "brand_id" TEXT NOT NULL,
    "brand_line" TEXT,
    "color" TEXT NOT NULL,
    "modifier" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "type_name" TEXT NOT NULL,
    "type_id" TEXT NOT NULL,
    "order" TEXT NOT NULL DEFAULT '',
    "user_id" TEXT NOT NULL,
    CONSTRAINT "clothes_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "clothes_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "clothing_types" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "clothes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_clothes" ("brand_id", "brand_line", "brand_name", "color", "id", "modifier", "order", "quantity", "type_id", "type_name", "user_id") SELECT "brand_id", "brand_line", "brand_name", "color", "id", "modifier", "order", "quantity", "type_id", "type_name", "user_id" FROM "clothes";
DROP TABLE "clothes";
ALTER TABLE "new_clothes" RENAME TO "clothes";
CREATE UNIQUE INDEX "clothes_user_id_brand_name_brand_line_color_type_name_modifier_key" ON "clothes"("user_id", "brand_name", "brand_line", "color", "type_name", "modifier");
CREATE TABLE "new_containers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "containers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_containers" ("id", "name", "order", "quantity", "type", "user_id") SELECT "id", "name", "order", "quantity", "type", "user_id" FROM "containers";
DROP TABLE "containers";
ALTER TABLE "new_containers" RENAME TO "containers";
CREATE TABLE "new_electronics" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'Accessory',
    "brand_name" TEXT,
    "brand_id" TEXT,
    "model" TEXT,
    "serial_number" TEXT,
    "acquired_at" DATETIME,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "user_id" TEXT NOT NULL,
    CONSTRAINT "electronics_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "electronics_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_electronics" ("acquired_at", "brand_id", "brand_name", "id", "kind", "model", "name", "notes", "order", "quantity", "serial_number", "user_id") SELECT "acquired_at", "brand_id", "brand_name", "id", "kind", "model", "name", "notes", "order", "quantity", "serial_number", "user_id" FROM "electronics";
DROP TABLE "electronics";
ALTER TABLE "new_electronics" RENAME TO "electronics";
CREATE INDEX "electronics_user_id_idx" ON "electronics"("user_id");
CREATE TABLE "new_luggage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "luggage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_luggage" ("id", "name", "order", "quantity", "user_id") SELECT "id", "name", "order", "quantity", "user_id" FROM "luggage";
DROP TABLE "luggage";
ALTER TABLE "new_luggage" RENAME TO "luggage";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "item_images_clothing_id_position_idx" ON "item_images"("clothing_id", "position");

-- CreateIndex
CREATE INDEX "item_images_luggage_id_position_idx" ON "item_images"("luggage_id", "position");

-- CreateIndex
CREATE INDEX "item_images_container_id_position_idx" ON "item_images"("container_id", "position");

-- CreateIndex
CREATE INDEX "item_images_electronic_id_position_idx" ON "item_images"("electronic_id", "position");

-- CreateIndex
CREATE INDEX "item_images_bathroom_product_id_position_idx" ON "item_images"("bathroom_product_id", "position");

