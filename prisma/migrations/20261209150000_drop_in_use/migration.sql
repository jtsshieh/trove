-- A durable item is simply at a place, or out: "in use" belongs to consumables
-- only. Fold every in-use holding into the stored holding at the same place.
UPDATE "holdings" SET "quantity" = "quantity" + (
  SELECT SUM(u."quantity") FROM "holdings" u
  WHERE u."state" = 'InUse' AND u."item_id" = "holdings"."item_id" AND u."place_id" = "holdings"."place_id"
)
WHERE "state" = 'Stored' AND "out_to" IS NULL AND EXISTS (
  SELECT 1 FROM "holdings" u
  WHERE u."state" = 'InUse' AND u."item_id" = "holdings"."item_id" AND u."place_id" = "holdings"."place_id"
);

DELETE FROM "holdings" WHERE "state" = 'InUse' AND EXISTS (
  SELECT 1 FROM "holdings" s
  WHERE s."state" = 'Stored' AND s."out_to" IS NULL AND s."item_id" = "holdings"."item_id" AND s."place_id" = "holdings"."place_id"
);

UPDATE "holdings" SET "state" = 'Stored' WHERE "state" = 'InUse';

-- Flips between stored and in use no longer mean anything.
DELETE FROM "movements" WHERE "kind" = 'StateChange';
UPDATE "movements" SET "from_state" = 'Stored' WHERE "from_state" = 'InUse';
UPDATE "movements" SET "to_state" = 'Stored' WHERE "to_state" = 'InUse';
