-- Multipacks: how many pieces each pack of an order holds (prices stay per pack).
ALTER TABLE "clothing_orders" ADD COLUMN "pack_size" INTEGER NOT NULL DEFAULT 1;
