-- A stock count: one "Counted" line per supply, with how many there were before and
-- after it was counted at a place. (The kind is stored as text, so `Counted` needs
-- no change here.)

-- AlterTable
ALTER TABLE "movements" ADD COLUMN "from_quantity" INTEGER;
ALTER TABLE "movements" ADD COLUMN "to_quantity" INTEGER;
