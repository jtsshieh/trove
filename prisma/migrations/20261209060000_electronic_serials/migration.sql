-- Serial numbers per unit: an item you have two of keeps one serial for each.
CREATE TABLE "electronic_serials" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "electronic_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "serial" TEXT NOT NULL,
    CONSTRAINT "electronic_serials_electronic_id_fkey" FOREIGN KEY ("electronic_id") REFERENCES "electronics" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "electronic_serials_electronic_id_idx" ON "electronic_serials"("electronic_id");

-- Move each item's serial over, splitting the comma-separated lists used for
-- several units ("A, B") into one row per unit.
WITH RECURSIVE split(electronic_id, position, serial, rest) AS (
    SELECT "id", 0, '', trim("serial_number") || ','
    FROM "electronics"
    WHERE "serial_number" IS NOT NULL AND trim("serial_number") <> ''
    UNION ALL
    SELECT electronic_id, position + 1,
           trim(substr(rest, 1, instr(rest, ',') - 1)),
           substr(rest, instr(rest, ',') + 1)
    FROM split
    WHERE rest <> ''
)
INSERT INTO "electronic_serials" ("id", "electronic_id", "position", "serial")
SELECT lower(hex(randomblob(12))), electronic_id, position - 1, serial
FROM split
WHERE position > 0 AND serial <> '';

ALTER TABLE "electronics" DROP COLUMN "serial_number";
