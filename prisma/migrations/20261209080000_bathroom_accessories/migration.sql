-- A bathroom product can go with another: a toothbrush's travel case and dock.
-- Added in place (not a table rebuild) so the item-registry trigger on this table stays.
ALTER TABLE "bathroom_products" ADD COLUMN "for_id" TEXT REFERENCES "bathroom_products" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
