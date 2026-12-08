-- A product's name is now what it is; the brand, product line and scent tell
-- products apart alongside it.
DROP INDEX "bathroom_products_user_id_name_key";

-- AlterTable
ALTER TABLE "bathroom_products" ADD COLUMN "line" TEXT;
ALTER TABLE "bathroom_products" ADD COLUMN "scent" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "bathroom_products_user_id_brand_name_line_name_scent_key" ON "bathroom_products"("user_id", "brand_name", "line", "name", "scent");

-- AlterTable
ALTER TABLE "bathroom_variants" ADD COLUMN "weight_g" REAL;
ALTER TABLE "bathroom_variants" ADD COLUMN "count" INTEGER;

-- AlterTable
ALTER TABLE "bathroom_batches" ADD COLUMN "retailer" TEXT;
ALTER TABLE "bathroom_batches" ADD COLUMN "order_number" TEXT;
ALTER TABLE "bathroom_batches" ADD COLUMN "unit_price_cents" INTEGER;
ALTER TABLE "bathroom_batches" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD';
