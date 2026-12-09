-- A product can read its sizes in its own unit (fl oz on a US bottle).
ALTER TABLE "bathroom_products" ADD COLUMN "size_unit" TEXT;
