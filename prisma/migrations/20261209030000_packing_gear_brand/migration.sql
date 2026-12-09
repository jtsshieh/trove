-- Luggage and containers get a brand, product line and color, like gear: the
-- tile shows the brand's logo, the line as its title, and what it is with its
-- color under it.

-- AlterTable
ALTER TABLE "luggage" ADD COLUMN "brand_name" TEXT;
ALTER TABLE "luggage" ADD COLUMN "line" TEXT;
ALTER TABLE "luggage" ADD COLUMN "color" TEXT;

-- AlterTable
ALTER TABLE "containers" ADD COLUMN "brand_name" TEXT;
ALTER TABLE "containers" ADD COLUMN "line" TEXT;
ALTER TABLE "containers" ADD COLUMN "color" TEXT;
