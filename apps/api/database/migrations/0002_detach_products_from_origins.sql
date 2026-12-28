ALTER TABLE "products" DROP CONSTRAINT "products_origin_id_origins_origin_id_fk";
--> statement-breakpoint
ALTER TABLE "products" DROP CONSTRAINT "products_territory_id_territories_territory_id_fk";
--> statement-breakpoint
DROP INDEX "products_originID_idx";--> statement-breakpoint
DROP INDEX "products_territoryID_idx";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "origin_id";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "territory_id";