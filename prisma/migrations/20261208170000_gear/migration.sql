-- CreateTable
CREATE TABLE "gear" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "line" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'Other',
    "brand_name" TEXT,
    "model" TEXT,
    "color" TEXT,
    "size" TEXT,
    "acquired_at" DATETIME,
    "in_storage" BOOLEAN NOT NULL DEFAULT false,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "user_id" TEXT NOT NULL,
    CONSTRAINT "gear_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "gear_orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gear_id" TEXT NOT NULL,
    "retailer" TEXT NOT NULL,
    "order_number" TEXT,
    "ordered_at" DATETIME,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_price_cents" INTEGER,
    "list_price_cents" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    CONSTRAINT "gear_orders_gear_id_fkey" FOREIGN KEY ("gear_id") REFERENCES "gear" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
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
    CONSTRAINT "item_images_clothing_id_fkey" FOREIGN KEY ("clothing_id") REFERENCES "clothes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_luggage_id_fkey" FOREIGN KEY ("luggage_id") REFERENCES "luggage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_container_id_fkey" FOREIGN KEY ("container_id") REFERENCES "containers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_bathroom_product_id_fkey" FOREIGN KEY ("bathroom_product_id") REFERENCES "bathroom_products" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "item_images_gear_id_fkey" FOREIGN KEY ("gear_id") REFERENCES "gear" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- Exactly one owner per photo.
    CHECK ((("clothing_id" IS NOT NULL) + ("luggage_id" IS NOT NULL) + ("container_id" IS NOT NULL) + ("electronic_id" IS NOT NULL) + ("bathroom_product_id" IS NOT NULL) + ("gear_id" IS NOT NULL)) = 1)
);
INSERT INTO "new_item_images" ("bathroom_product_id", "clothing_id", "container_id", "electronic_id", "id", "key", "label", "luggage_id", "position") SELECT "bathroom_product_id", "clothing_id", "container_id", "electronic_id", "id", "key", "label", "luggage_id", "position" FROM "item_images";
DROP TABLE "item_images";
ALTER TABLE "new_item_images" RENAME TO "item_images";
CREATE INDEX "item_images_clothing_id_position_idx" ON "item_images"("clothing_id", "position");
CREATE INDEX "item_images_luggage_id_position_idx" ON "item_images"("luggage_id", "position");
CREATE INDEX "item_images_container_id_position_idx" ON "item_images"("container_id", "position");
CREATE INDEX "item_images_electronic_id_position_idx" ON "item_images"("electronic_id", "position");
CREATE INDEX "item_images_bathroom_product_id_position_idx" ON "item_images"("bathroom_product_id", "position");
CREATE INDEX "item_images_gear_id_position_idx" ON "item_images"("gear_id", "position");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "gear_user_id_idx" ON "gear"("user_id");

-- CreateIndex
CREATE INDEX "gear_orders_gear_id_idx" ON "gear_orders"("gear_id");

