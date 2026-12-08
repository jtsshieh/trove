-- AlterTable
ALTER TABLE "brands" ADD COLUMN "logo_key" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_user_settings" (
    "user_id" TEXT NOT NULL PRIMARY KEY,
    "default_provision_view" TEXT NOT NULL DEFAULT 'List',
    "tile_style" TEXT NOT NULL DEFAULT 'Cards',
    "volume_unit" TEXT NOT NULL DEFAULT 'Milliliters',
    CONSTRAINT "user_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_user_settings" ("default_provision_view", "user_id", "volume_unit") SELECT "default_provision_view", "user_id", "volume_unit" FROM "user_settings";
DROP TABLE "user_settings";
ALTER TABLE "new_user_settings" RENAME TO "user_settings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

