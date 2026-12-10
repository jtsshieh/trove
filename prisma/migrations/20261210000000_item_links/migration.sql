-- Things that belong together, across every app: an item attached to a host it can't
-- be parted from (a drive in its NAS), and sets of things that go together but can be
-- apart (a toothbrush, its travel case and its charger).

-- CreateTable
CREATE TABLE "item_sets" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "item_sets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "item_sets_user_id_idx" ON "item_sets"("user_id");

-- An item's host and its set.
ALTER TABLE "items" ADD COLUMN "attached_to_id" TEXT REFERENCES "items" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "items" ADD COLUMN "attached_at" DATETIME;
ALTER TABLE "items" ADD COLUMN "set_id" TEXT REFERENCES "item_sets" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "items_attached_to_id_idx" ON "items"("attached_to_id");
CREATE INDEX "items_set_id_idx" ON "items"("set_id");

-- A consumable unit put on an item (a screen protector on a phone).
ALTER TABLE "item_units" ADD COLUMN "on_item_id" TEXT REFERENCES "items" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "item_units_on_item_id_idx" ON "item_units"("on_item_id");

-- The log: what an attached item did along with its host, and which host.
ALTER TABLE "movements" ADD COLUMN "with_id" TEXT REFERENCES "movements" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "movements" ADD COLUMN "host_id" TEXT REFERENCES "items" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "movements_host_id_idx" ON "movements"("host_id");

-- Home's parts (a desktop on its desk frame) become attached to their piece, but only
-- where nothing would move: none of the part is checked out, and every holding of it
-- is at a place its piece is too. Its units are counted on its own record, so its
-- holdings go; it rides with its piece from now on.
CREATE TEMP TABLE "_parts" AS
SELECT part."id" AS "item_id", piece."id" AS "host_id", part."user_id" AS "user_id",
       (SELECT h."place_id" FROM "holdings" h WHERE h."item_id" = part."id" ORDER BY h."since" LIMIT 1) AS "from_place_id",
       (SELECT h."place_id" FROM "holdings" h WHERE h."item_id" = piece."id" AND h."state" = 'Stored' ORDER BY h."quantity" DESC, h."since" LIMIT 1) AS "to_place_id",
       f."quantity" AS "quantity",
       NOT EXISTS (
           SELECT 1 FROM "holdings" h WHERE h."item_id" = part."id"
             AND (h."state" = 'Out' OR h."place_id" NOT IN (SELECT ph."place_id" FROM "holdings" ph WHERE ph."item_id" = piece."id"))
       ) AS "safe"
FROM "furniture" f
JOIN "items" part ON part."furniture_id" = f."id"
JOIN "items" piece ON piece."furniture_id" = f."for_id"
WHERE f."for_id" IS NOT NULL;

UPDATE "items" SET
    "attached_to_id" = (SELECT p."host_id" FROM "_parts" p WHERE p."item_id" = "items"."id"),
    "attached_at" = CURRENT_TIMESTAMP
WHERE "id" IN (SELECT "item_id" FROM "_parts" WHERE "safe");

INSERT INTO "movements" ("id", "at", "kind", "quantity", "item_id", "from_place_id", "from_label", "from_state", "to_place_id", "to_label", "reason", "host_id", "user_id")
SELECT 'm' || lower(hex(randomblob(12))), CURRENT_TIMESTAMP, 'Attached', p."quantity", p."item_id",
       p."from_place_id", (SELECT "name" FROM "places" WHERE "id" = p."from_place_id"), CASE WHEN p."from_place_id" IS NULL THEN NULL ELSE 'Stored' END,
       p."to_place_id", (SELECT "name" FROM "places" WHERE "id" = p."to_place_id"), 'Was a part of it', p."host_id", p."user_id"
FROM "_parts" p WHERE p."safe";

DELETE FROM "holdings" WHERE "item_id" IN (SELECT "item_id" FROM "_parts" WHERE "safe");

-- Everything else that went together becomes a set: Bathroom's "goes with" (a
-- toothbrush's case and dock), Electronics' accessory links (an iPad and its pencil),
-- and any Home part that sits apart from its piece. Linked items form one set each,
-- however they were linked (a cable linked to two devices puts all three together).
CREATE TEMP TABLE "_edges" ("a" TEXT NOT NULL, "b" TEXT NOT NULL);
INSERT INTO "_edges" ("a", "b")
SELECT acc."id", host."id"
FROM "bathroom_products" bp
JOIN "items" acc ON acc."bathroom_product_id" = bp."id"
JOIN "items" host ON host."bathroom_product_id" = bp."for_id"
WHERE bp."for_id" IS NOT NULL;
INSERT INTO "_edges" ("a", "b")
SELECT device."id", accessory."id"
FROM "electronic_links" l
JOIN "items" device ON device."electronic_id" = l."device_id"
JOIN "items" accessory ON accessory."electronic_id" = l."accessory_id";
INSERT INTO "_edges" ("a", "b") SELECT "item_id", "host_id" FROM "_parts" WHERE NOT "safe";

CREATE TEMP TABLE "_members" AS
WITH RECURSIVE
    "und"("a", "b") AS (SELECT "a", "b" FROM "_edges" UNION SELECT "b", "a" FROM "_edges"),
    "reach"("node", "other") AS (
        SELECT "a", "a" FROM "und"
        UNION
        SELECT r."node", u."b" FROM "reach" r JOIN "und" u ON u."a" = r."other"
    )
SELECT "node" AS "item_id", 'set_' || min("other") AS "set_id" FROM "reach" GROUP BY "node";

INSERT INTO "item_sets" ("id", "created_at", "user_id")
SELECT DISTINCT m."set_id", CURRENT_TIMESTAMP, i."user_id"
FROM "_members" m JOIN "items" i ON i."id" = m."item_id"
WHERE m."item_id" = substr(m."set_id", 5);

UPDATE "items" SET "set_id" = (SELECT m."set_id" FROM "_members" m WHERE m."item_id" = "items"."id")
WHERE "id" IN (SELECT "item_id" FROM "_members");

DROP TABLE "_members";
DROP TABLE "_edges";
DROP TABLE "_parts";
