-- Places becomes the state manager: nested places, a registry of every item,
-- holdings (how many of an item are where, in what state) and the move log.
-- CreateTable
CREATE TABLE "items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "domain" TEXT NOT NULL,
    "clothing_id" TEXT,
    "electronic_id" TEXT,
    "gear_id" TEXT,
    "luggage_id" TEXT,
    "container_id" TEXT,
    "document_id" TEXT,
    "bathroom_product_id" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "items_clothing_id_fkey" FOREIGN KEY ("clothing_id") REFERENCES "clothes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_gear_id_fkey" FOREIGN KEY ("gear_id") REFERENCES "gear" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_luggage_id_fkey" FOREIGN KEY ("luggage_id") REFERENCES "luggage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_container_id_fkey" FOREIGN KEY ("container_id") REFERENCES "containers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_bathroom_product_id_fkey" FOREIGN KEY ("bathroom_product_id") REFERENCES "bathroom_products" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "holdings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "item_id" TEXT NOT NULL,
    "place_id" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'Stored',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "out_to" TEXT,
    "due_at" DATETIME,
    "since" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "holdings_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "holdings_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "movements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "item_id" TEXT NOT NULL,
    "variant_label" TEXT,
    "from_place_id" TEXT,
    "to_place_id" TEXT,
    "from_state" TEXT,
    "to_state" TEXT,
    "from_label" TEXT,
    "to_label" TEXT,
    "reason" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "movements_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "movements_from_place_id_fkey" FOREIGN KEY ("from_place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "movements_to_place_id_fkey" FOREIGN KEY ("to_place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "movements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_places" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "parent_id" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "places_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "places" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "places_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_places" ("id", "name", "order", "user_id") SELECT "id", "name", "order", "user_id" FROM "places";
DROP TABLE "places";
ALTER TABLE "new_places" RENAME TO "places";
CREATE UNIQUE INDEX "places_user_id_parent_id_name_key" ON "places"("user_id", "parent_id", "name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "items_clothing_id_key" ON "items"("clothing_id");

-- CreateIndex
CREATE UNIQUE INDEX "items_electronic_id_key" ON "items"("electronic_id");

-- CreateIndex
CREATE UNIQUE INDEX "items_gear_id_key" ON "items"("gear_id");

-- CreateIndex
CREATE UNIQUE INDEX "items_luggage_id_key" ON "items"("luggage_id");

-- CreateIndex
CREATE UNIQUE INDEX "items_container_id_key" ON "items"("container_id");

-- CreateIndex
CREATE UNIQUE INDEX "items_document_id_key" ON "items"("document_id");

-- CreateIndex
CREATE UNIQUE INDEX "items_bathroom_product_id_key" ON "items"("bathroom_product_id");

-- CreateIndex
CREATE INDEX "items_user_id_idx" ON "items"("user_id");

-- CreateIndex
CREATE INDEX "holdings_item_id_idx" ON "holdings"("item_id");

-- CreateIndex
CREATE INDEX "holdings_place_id_idx" ON "holdings"("place_id");

-- CreateIndex
CREATE INDEX "movements_item_id_at_idx" ON "movements"("item_id", "at");

-- CreateIndex
CREATE INDEX "movements_user_id_at_idx" ON "movements"("user_id", "at");


-- Every section's items get a registry row as they're added, so holdings,
-- moves and orders can point at any item. Deleting an item cascades.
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

-- Register the items that already exist.
INSERT INTO "items" ("id", "domain", "clothing_id", "user_id") SELECT 'i' || lower(hex(randomblob(12))), 'Clothing', "id", "user_id" FROM "clothes";
INSERT INTO "items" ("id", "domain", "electronic_id", "user_id") SELECT 'i' || lower(hex(randomblob(12))), 'Electronic', "id", "user_id" FROM "electronics";
INSERT INTO "items" ("id", "domain", "gear_id", "user_id") SELECT 'i' || lower(hex(randomblob(12))), 'Gear', "id", "user_id" FROM "gear";
INSERT INTO "items" ("id", "domain", "luggage_id", "user_id") SELECT 'i' || lower(hex(randomblob(12))), 'Luggage', "id", "user_id" FROM "luggage";
INSERT INTO "items" ("id", "domain", "container_id", "user_id") SELECT 'i' || lower(hex(randomblob(12))), 'Container', "id", "user_id" FROM "containers";
INSERT INTO "items" ("id", "domain", "document_id", "user_id") SELECT 'i' || lower(hex(randomblob(12))), 'Document', "id", "user_id" FROM "documents";
INSERT INTO "items" ("id", "domain", "bathroom_product_id", "user_id") SELECT 'i' || lower(hex(randomblob(12))), 'BathroomProduct', "id", "user_id" FROM "bathroom_products";

-- Each kept item starts out stored, all of it, at the place it named. Bathroom
-- toiletries and towels are placed per unit already, so only appliances move over.
INSERT INTO "holdings" ("id", "item_id", "place_id", "state", "quantity")
SELECT 'h' || lower(hex(randomblob(12))), i."id", x."place_id", 'Stored', x."quantity"
FROM "items" i
JOIN (
  SELECT "id", "place_id", "quantity", "archived_at" FROM "clothes"
  UNION ALL SELECT "id", "place_id", "quantity", "archived_at" FROM "electronics"
  UNION ALL SELECT "id", "place_id", "quantity", "archived_at" FROM "gear"
  UNION ALL SELECT "id", "place_id", "quantity", "archived_at" FROM "luggage"
  UNION ALL SELECT "id", "place_id", "quantity", "archived_at" FROM "containers"
  UNION ALL SELECT "id", "place_id", 1, "archived_at" FROM "documents"
  UNION ALL SELECT "id", "place_id", 1, "archived_at" FROM "bathroom_products" WHERE "nature" = 'Appliance'
) x ON x."id" IN (i."clothing_id", i."electronic_id", i."gear_id", i."luggage_id", i."container_id", i."document_id", i."bathroom_product_id")
WHERE x."place_id" IS NOT NULL AND x."archived_at" IS NULL AND x."quantity" > 0;

-- The log starts with where everything was.
INSERT INTO "movements" ("id", "kind", "quantity", "item_id", "to_place_id", "to_state", "to_label", "reason", "user_id")
SELECT 'm' || lower(hex(randomblob(12))), 'Initial', h."quantity", h."item_id", h."place_id", 'Stored', p."name", 'Where it was when Places started', i."user_id"
FROM "holdings" h JOIN "items" i ON i."id" = h."item_id" JOIN "places" p ON p."id" = h."place_id";
