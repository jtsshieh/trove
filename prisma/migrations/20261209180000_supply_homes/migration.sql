-- Where a supply is used and where its spares wait, one per top-level place.
CREATE TABLE "supply_homes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "item_id" TEXT NOT NULL,
    "place_id" TEXT NOT NULL,
    "stock_place_id" TEXT,
    CONSTRAINT "supply_homes_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "supply_homes_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "supply_homes_stock_place_id_fkey" FOREIGN KEY ("stock_place_id") REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "supply_homes_item_id_place_id_key" ON "supply_homes"("item_id", "place_id");
CREATE INDEX "supply_homes_place_id_idx" ON "supply_homes"("place_id");
