-- What a bought batch listed at before discounts ("Regular Price" on a receipt), per unit.
ALTER TABLE "item_batches" ADD COLUMN "list_price_cents" INTEGER;
