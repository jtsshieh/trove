-- Consumables can be open (the bottle in use) apart from sealed (InStock) and
-- checked out for a trip (InUse). The new Open state needs no change to the TEXT
-- column; every existing unit stays as it is, so sealed ones stay sealed.
ALTER TABLE "bathroom_units" ADD COLUMN "opened_at" DATETIME;

-- A variant can be a refill (a pouch) for the product's bottles.
ALTER TABLE "bathroom_variants" ADD COLUMN "is_refill" BOOLEAN NOT NULL DEFAULT false;

-- The La Roche-Posay Purifying Foaming Cleanser refill pouch.
UPDATE "bathroom_variants" SET "is_refill" = true WHERE "id" = '4aef0511-2544-4eb2-8fb2-e1124e5e45bb';
