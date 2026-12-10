-- Travel bottles: a Bottle container's size, how it dispenses and the thickest product it takes.
ALTER TABLE "containers" ADD COLUMN "capacity_ml" REAL;
ALTER TABLE "containers" ADD COLUMN "style" TEXT;
ALTER TABLE "containers" ADD COLUMN "holds" TEXT;

-- A toiletry decanted into one of those bottles for a trip, how much, and when the bottle went out with it.
ALTER TABLE "essential_provisions" ADD COLUMN "decant_container_id" TEXT REFERENCES "containers" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "essential_provisions" ADD COLUMN "fill_ml" REAL;
ALTER TABLE "essential_provisions" ADD COLUMN "decant_out_at" DATETIME;

-- Templates remember the bottle, so a trip that imports one starts decanted.
ALTER TABLE "essential_group_items" ADD COLUMN "decant_container_id" TEXT REFERENCES "containers" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "essential_group_items" ADD COLUMN "fill_ml" REAL;
