-- Where a place's supplies are restocked from, when their spares are kept elsewhere.
ALTER TABLE "places" ADD COLUMN "restock_from_id" TEXT REFERENCES "places" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
