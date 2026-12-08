-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_essential_group_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "bathroom_variant_id" TEXT,
    "electronic_id" TEXT,
    "document_id" TEXT,
    "gear_id" TEXT,
    CONSTRAINT "essential_group_items_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "essential_groups" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_bathroom_variant_id_fkey" FOREIGN KEY ("bathroom_variant_id") REFERENCES "bathroom_variants" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_gear_id_fkey" FOREIGN KEY ("gear_id") REFERENCES "gear" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_essential_group_items" ("bathroom_variant_id", "document_id", "electronic_id", "group_id", "id", "kind", "order") SELECT "bathroom_variant_id", "document_id", "electronic_id", "group_id", "id", "kind", "order" FROM "essential_group_items";
DROP TABLE "essential_group_items";
ALTER TABLE "new_essential_group_items" RENAME TO "essential_group_items";
CREATE TABLE "new_essential_provisions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "section" TEXT NOT NULL DEFAULT 'Universal',
    "day" DATETIME,
    "day_order" TEXT NOT NULL,
    "packed" BOOLEAN NOT NULL DEFAULT false,
    "container_order" TEXT,
    "trip_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "bathroom_variant_id" TEXT,
    "electronic_id" TEXT,
    "document_id" TEXT,
    "gear_id" TEXT,
    "bathroom_unit_id" TEXT,
    "container_provision_id" TEXT,
    "containerless" BOOLEAN NOT NULL DEFAULT false,
    "luggage_provision_id" TEXT,
    "luggage_order" TEXT,
    "trip_essential_group_id" TEXT,
    CONSTRAINT "essential_provisions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_bathroom_variant_id_fkey" FOREIGN KEY ("bathroom_variant_id") REFERENCES "bathroom_variants" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_gear_id_fkey" FOREIGN KEY ("gear_id") REFERENCES "gear" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_bathroom_unit_id_fkey" FOREIGN KEY ("bathroom_unit_id") REFERENCES "bathroom_units" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_container_provision_id_fkey" FOREIGN KEY ("container_provision_id") REFERENCES "container_provisions" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_luggage_provision_id_fkey" FOREIGN KEY ("luggage_provision_id") REFERENCES "luggage_provisions" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_trip_essential_group_id_fkey" FOREIGN KEY ("trip_essential_group_id") REFERENCES "trip_essential_groups" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_essential_provisions" ("bathroom_unit_id", "bathroom_variant_id", "container_order", "container_provision_id", "containerless", "day", "day_order", "document_id", "electronic_id", "id", "kind", "luggage_order", "luggage_provision_id", "packed", "section", "trip_essential_group_id", "trip_id") SELECT "bathroom_unit_id", "bathroom_variant_id", "container_order", "container_provision_id", "containerless", "day", "day_order", "document_id", "electronic_id", "id", "kind", "luggage_order", "luggage_provision_id", "packed", "section", "trip_essential_group_id", "trip_id" FROM "essential_provisions";
DROP TABLE "essential_provisions";
ALTER TABLE "new_essential_provisions" RENAME TO "essential_provisions";
CREATE INDEX "essential_provisions_trip_id_section_day_idx" ON "essential_provisions"("trip_id", "section", "day");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

