-- CreateTable
CREATE TABLE "furniture" (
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
    "place_id" TEXT,
    "archived_at" DATETIME,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "furniture_for_id_fkey" FOREIGN KEY ("for_id") REFERENCES "furniture" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "furniture_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "furniture_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "furniture_orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "furniture_id" TEXT NOT NULL,
    "retailer" TEXT NOT NULL,
    "order_number" TEXT,
    "ordered_at" DATETIME,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_price_cents" INTEGER,
    "list_price_cents" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    CONSTRAINT "furniture_orders_furniture_id_fkey" FOREIGN KEY ("furniture_id") REFERENCES "furniture" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
-- The sections' item-registry triggers name "items"; drop them while it is rebuilt.
DROP TRIGGER "items_after_clothes";
DROP TRIGGER "items_after_electronics";
DROP TRIGGER "items_after_gear";
DROP TRIGGER "items_after_luggage";
DROP TRIGGER "items_after_containers";
DROP TRIGGER "items_after_documents";
DROP TRIGGER "items_after_bathroom_products";
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_item_images" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "label" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "clothing_id" TEXT,
    "luggage_id" TEXT,
    "container_id" TEXT,
    "electronic_id" TEXT,
    "bathroom_product_id" TEXT,
    "gear_id" TEXT,
    "furniture_id" TEXT,
    CONSTRAINT "item_images_clothing_id_fkey" FOREIGN KEY ("clothing_id") REFERENCES "clothes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_luggage_id_fkey" FOREIGN KEY ("luggage_id") REFERENCES "luggage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_container_id_fkey" FOREIGN KEY ("container_id") REFERENCES "containers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_bathroom_product_id_fkey" FOREIGN KEY ("bathroom_product_id") REFERENCES "bathroom_products" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_gear_id_fkey" FOREIGN KEY ("gear_id") REFERENCES "gear" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_furniture_id_fkey" FOREIGN KEY ("furniture_id") REFERENCES "furniture" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- Exactly one owner per photo.
    CHECK ((("clothing_id" IS NOT NULL) + ("luggage_id" IS NOT NULL) + ("container_id" IS NOT NULL) + ("electronic_id" IS NOT NULL) + ("bathroom_product_id" IS NOT NULL) + ("gear_id" IS NOT NULL) + ("furniture_id" IS NOT NULL)) = 1)
);
INSERT INTO "new_item_images" ("bathroom_product_id", "clothing_id", "container_id", "electronic_id", "gear_id", "id", "key", "label", "luggage_id", "position") SELECT "bathroom_product_id", "clothing_id", "container_id", "electronic_id", "gear_id", "id", "key", "label", "luggage_id", "position" FROM "item_images";
DROP TABLE "item_images";
ALTER TABLE "new_item_images" RENAME TO "item_images";
CREATE INDEX "item_images_clothing_id_position_idx" ON "item_images"("clothing_id", "position");
CREATE INDEX "item_images_luggage_id_position_idx" ON "item_images"("luggage_id", "position");
CREATE INDEX "item_images_container_id_position_idx" ON "item_images"("container_id", "position");
CREATE INDEX "item_images_electronic_id_position_idx" ON "item_images"("electronic_id", "position");
CREATE INDEX "item_images_bathroom_product_id_position_idx" ON "item_images"("bathroom_product_id", "position");
CREATE INDEX "item_images_gear_id_position_idx" ON "item_images"("gear_id", "position");
CREATE INDEX "item_images_furniture_id_position_idx" ON "item_images"("furniture_id", "position");
CREATE TABLE "new_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "domain" TEXT NOT NULL,
    "clothing_id" TEXT,
    "electronic_id" TEXT,
    "gear_id" TEXT,
    "luggage_id" TEXT,
    "container_id" TEXT,
    "document_id" TEXT,
    "bathroom_product_id" TEXT,
    "furniture_id" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "items_clothing_id_fkey" FOREIGN KEY ("clothing_id") REFERENCES "clothes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_gear_id_fkey" FOREIGN KEY ("gear_id") REFERENCES "gear" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_luggage_id_fkey" FOREIGN KEY ("luggage_id") REFERENCES "luggage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_container_id_fkey" FOREIGN KEY ("container_id") REFERENCES "containers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_bathroom_product_id_fkey" FOREIGN KEY ("bathroom_product_id") REFERENCES "bathroom_products" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_furniture_id_fkey" FOREIGN KEY ("furniture_id") REFERENCES "furniture" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_items" ("bathroom_product_id", "clothing_id", "container_id", "document_id", "domain", "electronic_id", "gear_id", "id", "luggage_id", "user_id") SELECT "bathroom_product_id", "clothing_id", "container_id", "document_id", "domain", "electronic_id", "gear_id", "id", "luggage_id", "user_id" FROM "items";
DROP TABLE "items";
ALTER TABLE "new_items" RENAME TO "items";
CREATE UNIQUE INDEX "items_clothing_id_key" ON "items"("clothing_id");
CREATE UNIQUE INDEX "items_electronic_id_key" ON "items"("electronic_id");
CREATE UNIQUE INDEX "items_gear_id_key" ON "items"("gear_id");
CREATE UNIQUE INDEX "items_luggage_id_key" ON "items"("luggage_id");
CREATE UNIQUE INDEX "items_container_id_key" ON "items"("container_id");
CREATE UNIQUE INDEX "items_document_id_key" ON "items"("document_id");
CREATE UNIQUE INDEX "items_bathroom_product_id_key" ON "items"("bathroom_product_id");
CREATE UNIQUE INDEX "items_furniture_id_key" ON "items"("furniture_id");
CREATE INDEX "items_user_id_idx" ON "items"("user_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "furniture_user_id_idx" ON "furniture"("user_id");

-- CreateIndex
CREATE INDEX "furniture_orders_furniture_id_idx" ON "furniture_orders"("furniture_id");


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

-- Every new piece of furniture gets its row in the item registry, like the other sections.
CREATE TRIGGER "items_after_furniture" AFTER INSERT ON "furniture" BEGIN
  INSERT INTO "items" ("id", "domain", "furniture_id", "user_id") VALUES ('i' || lower(hex(randomblob(12))), 'Furniture', NEW."id", NEW."user_id");
END;
