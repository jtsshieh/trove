-- Each bathroom type files its products under a catalog tab. New types start
-- under Other until the user picks a category.
ALTER TABLE "bathroom_types" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'Other';

-- The user's existing types, by name.
UPDATE "bathroom_types" SET "category" = 'Skincare' WHERE "name" IN ('Moisturizer', 'Sunscreen', 'Face Cleanser', 'Acne Patches');
UPDATE "bathroom_types" SET "category" = 'OralCare' WHERE "name" IN ('Toothbrush', 'Brush Heads', 'Toothpaste', 'Mouthwash', 'Retainer Care');
UPDATE "bathroom_types" SET "category" = 'HairBody' WHERE "name" IN ('Body Wash', 'Conditioner', 'Deodorant', 'Hand Soap');
UPDATE "bathroom_types" SET "category" = 'Shaving' WHERE "name" IN ('Razor', 'Razor Blades', 'Shave Cream');
UPDATE "bathroom_types" SET "category" = 'EyeCare' WHERE "name" IN ('Contact Lens Care');
