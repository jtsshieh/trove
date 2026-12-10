-- Containers keep the orders they came from, like gear (a set of travel bottles).

-- CreateTable
CREATE TABLE "container_orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "container_id" TEXT NOT NULL,
    "retailer" TEXT NOT NULL,
    "order_number" TEXT,
    "ordered_at" DATETIME,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_price_cents" INTEGER,
    "list_price_cents" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    CONSTRAINT "container_orders_container_id_fkey" FOREIGN KEY ("container_id") REFERENCES "containers" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "container_orders_container_id_idx" ON "container_orders"("container_id");
