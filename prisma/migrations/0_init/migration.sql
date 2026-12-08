-- CreateTable
CREATE TABLE "bathroom_products" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "nature" TEXT NOT NULL DEFAULT 'Consumable',
    "form" TEXT,
    "notes" TEXT,
    "image_key" TEXT,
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

-- CreateTable
CREATE TABLE "bathroom_variants" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT,
    "capacity_ml" REAL,
    "image_key" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "product_id" TEXT NOT NULL,
    CONSTRAINT "bathroom_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "bathroom_products" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "bathroom_batches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "quantity" INTEGER NOT NULL,
    "acquired_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "variant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "bathroom_batches_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "bathroom_variants" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "bathroom_batches_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "bathroom_units" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "state" TEXT NOT NULL DEFAULT 'InStock',
    "checked_out_at" DATETIME,
    "ended_at" DATETIME,
    "variant_id" TEXT NOT NULL,
    "batch_id" TEXT,
    "trip_id" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "bathroom_units_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "bathroom_variants" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "bathroom_units_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "bathroom_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_units_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bathroom_units_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "bathroom_types" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "bathroom_types_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "clothes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "brand_name" TEXT NOT NULL,
    "brand_id" TEXT NOT NULL,
    "brand_line" TEXT,
    "color" TEXT NOT NULL,
    "modifier" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "type_name" TEXT NOT NULL,
    "type_id" TEXT NOT NULL,
    "image_key" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "user_id" TEXT NOT NULL,
    CONSTRAINT "clothes_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "clothes_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "clothing_types" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "clothes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "trip_clothing_brings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bringing" INTEGER NOT NULL,
    "trip_id" TEXT NOT NULL,
    "clothing_id" TEXT NOT NULL,
    CONSTRAINT "trip_clothing_brings_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "trip_clothing_brings_clothing_id_fkey" FOREIGN KEY ("clothing_id") REFERENCES "clothes" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "brands" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "in_closet" BOOLEAN NOT NULL DEFAULT false,
    "in_bathroom" BOOLEAN NOT NULL DEFAULT false,
    "in_electronics" BOOLEAN NOT NULL DEFAULT false,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "brands_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "clothing_types" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "clothing_types_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "order" TEXT NOT NULL DEFAULT '',
    "user_id" TEXT NOT NULL,
    CONSTRAINT "documents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "electronics" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'Accessory',
    "brand_name" TEXT,
    "brand_id" TEXT,
    "model" TEXT,
    "serial_number" TEXT,
    "acquired_at" DATETIME,
    "image_key" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "order" TEXT NOT NULL DEFAULT '',
    "user_id" TEXT NOT NULL,
    CONSTRAINT "electronics_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "electronics_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "electronic_links" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "device_id" TEXT NOT NULL,
    "accessory_id" TEXT NOT NULL,
    CONSTRAINT "electronic_links_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "electronic_links_accessory_id_fkey" FOREIGN KEY ("accessory_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "essential_groups" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "essential_groups_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "trip_essential_groups" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "source_group_id" TEXT,
    CONSTRAINT "trip_essential_groups_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "trip_essential_groups_source_group_id_fkey" FOREIGN KEY ("source_group_id") REFERENCES "essential_groups" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "essential_group_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "bathroom_variant_id" TEXT,
    "electronic_id" TEXT,
    "document_id" TEXT,
    CONSTRAINT "essential_group_items_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "essential_groups" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_bathroom_variant_id_fkey" FOREIGN KEY ("bathroom_variant_id") REFERENCES "bathroom_variants" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_group_items_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "outfits" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "order" TEXT NOT NULL,
    "image_key" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "outfits_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "outfit_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "outfit_id" TEXT NOT NULL,
    "clothing_id" TEXT NOT NULL,
    CONSTRAINT "outfit_items_outfit_id_fkey" FOREIGN KEY ("outfit_id") REFERENCES "outfits" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "outfit_items_clothing_id_fkey" FOREIGN KEY ("clothing_id") REFERENCES "clothes" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "trip_outfits" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT,
    "day" DATETIME NOT NULL,
    "order" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "source_outfit_id" TEXT,
    CONSTRAINT "trip_outfits_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "trip_outfits_source_outfit_id_fkey" FOREIGN KEY ("source_outfit_id") REFERENCES "outfits" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "containers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "image_key" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "containers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "luggage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "image_key" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "luggage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "clothing_provisions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "section" TEXT NOT NULL DEFAULT 'Day',
    "day" DATETIME,
    "day_order" TEXT NOT NULL,
    "packed" BOOLEAN NOT NULL DEFAULT false,
    "container_order" TEXT,
    "trip_id" TEXT NOT NULL,
    "clothing_id" TEXT NOT NULL,
    "container_provision_id" TEXT,
    "containerless" BOOLEAN NOT NULL DEFAULT false,
    "luggage_provision_id" TEXT,
    "luggage_order" TEXT,
    "trip_outfit_id" TEXT,
    CONSTRAINT "clothing_provisions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "clothing_provisions_clothing_id_fkey" FOREIGN KEY ("clothing_id") REFERENCES "clothes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "clothing_provisions_container_provision_id_fkey" FOREIGN KEY ("container_provision_id") REFERENCES "container_provisions" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "clothing_provisions_luggage_provision_id_fkey" FOREIGN KEY ("luggage_provision_id") REFERENCES "luggage_provisions" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "clothing_provisions_trip_outfit_id_fkey" FOREIGN KEY ("trip_outfit_id") REFERENCES "trip_outfits" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "essential_provisions" (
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
    CONSTRAINT "essential_provisions_bathroom_unit_id_fkey" FOREIGN KEY ("bathroom_unit_id") REFERENCES "bathroom_units" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_container_provision_id_fkey" FOREIGN KEY ("container_provision_id") REFERENCES "container_provisions" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_luggage_provision_id_fkey" FOREIGN KEY ("luggage_provision_id") REFERENCES "luggage_provisions" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "essential_provisions_trip_essential_group_id_fkey" FOREIGN KEY ("trip_essential_group_id") REFERENCES "trip_essential_groups" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "container_provisions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "trip_id" TEXT NOT NULL,
    "container_id" TEXT NOT NULL,
    "trip_order" TEXT,
    "luggage_provision_id" TEXT,
    "luggage_order" TEXT,
    "packed" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "container_provisions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "container_provisions_container_id_fkey" FOREIGN KEY ("container_id") REFERENCES "containers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "container_provisions_luggage_provision_id_fkey" FOREIGN KEY ("luggage_provision_id") REFERENCES "luggage_provisions" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "luggage_provisions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "trip_id" TEXT NOT NULL,
    "luggage_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'CarryOn',
    "trip_order" TEXT,
    CONSTRAINT "luggage_provisions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "luggage_provisions_luggage_id_fkey" FOREIGN KEY ("luggage_id") REFERENCES "luggage" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "user_settings" (
    "user_id" TEXT NOT NULL PRIMARY KEY,
    "display_mode" TEXT NOT NULL DEFAULT 'Both',
    "default_provision_view" TEXT NOT NULL DEFAULT 'List',
    "piece_size" TEXT NOT NULL DEFAULT 'Compact',
    "volume_unit" TEXT NOT NULL DEFAULT 'Milliliters',
    CONSTRAINT "user_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "trips" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "start" DATETIME NOT NULL,
    "end" DATETIME NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'Provision',
    "user_id" TEXT NOT NULL,
    CONSTRAINT "trips_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "trip_day_notes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "day" DATETIME NOT NULL,
    "note" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    CONSTRAINT "trip_day_notes_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'USER'
);

-- CreateTable
CREATE TABLE "passkeys" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "credential_id" TEXT NOT NULL,
    "public_key" BLOB NOT NULL,
    "user_id" TEXT NOT NULL,
    "webauthn_user_id" TEXT NOT NULL,
    "counter" INTEGER NOT NULL,
    "transports" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsed" DATETIME,
    "aaguid" TEXT NOT NULL,
    CONSTRAINT "passkeys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "auth_challenges" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "challenge" TEXT NOT NULL,
    "expires_at" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "bathroom_products_user_id_name_key" ON "bathroom_products"("user_id", "name");

-- CreateIndex
CREATE INDEX "bathroom_variants_product_id_idx" ON "bathroom_variants"("product_id");

-- CreateIndex
CREATE INDEX "bathroom_batches_variant_id_acquired_at_idx" ON "bathroom_batches"("variant_id", "acquired_at");

-- CreateIndex
CREATE INDEX "bathroom_units_variant_id_state_idx" ON "bathroom_units"("variant_id", "state");

-- CreateIndex
CREATE UNIQUE INDEX "bathroom_types_user_id_name_key" ON "bathroom_types"("user_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "clothes_user_id_brand_name_brand_line_color_type_name_modifier_key" ON "clothes"("user_id", "brand_name", "brand_line", "color", "type_name", "modifier");

-- CreateIndex
CREATE UNIQUE INDEX "trip_clothing_brings_trip_id_clothing_id_key" ON "trip_clothing_brings"("trip_id", "clothing_id");

-- CreateIndex
CREATE UNIQUE INDEX "brands_user_id_name_key" ON "brands"("user_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "clothing_types_user_id_name_key" ON "clothing_types"("user_id", "name");

-- CreateIndex
CREATE INDEX "documents_user_id_idx" ON "documents"("user_id");

-- CreateIndex
CREATE INDEX "electronics_user_id_idx" ON "electronics"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "electronic_links_device_id_accessory_id_key" ON "electronic_links"("device_id", "accessory_id");

-- CreateIndex
CREATE UNIQUE INDEX "outfit_items_outfit_id_clothing_id_key" ON "outfit_items"("outfit_id", "clothing_id");

-- CreateIndex
CREATE INDEX "trip_outfits_trip_id_day_idx" ON "trip_outfits"("trip_id", "day");

-- CreateIndex
CREATE INDEX "clothing_provisions_trip_id_section_day_idx" ON "clothing_provisions"("trip_id", "section", "day");

-- CreateIndex
CREATE INDEX "clothing_provisions_clothing_id_trip_id_idx" ON "clothing_provisions"("clothing_id", "trip_id");

-- CreateIndex
CREATE INDEX "essential_provisions_trip_id_section_day_idx" ON "essential_provisions"("trip_id", "section", "day");

-- CreateIndex
CREATE UNIQUE INDEX "trip_day_notes_trip_id_day_key" ON "trip_day_notes"("trip_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "passkeys_credential_id_key" ON "passkeys"("credential_id");

-- CreateIndex
CREATE INDEX "auth_challenges_expires_at_idx" ON "auth_challenges"("expires_at");

