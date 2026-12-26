CREATE EXTENSION IF NOT EXISTS "pg_trgm";--> statement-breakpoint
CREATE INDEX "customs_nomenclatures_code_trgm_idx" ON "customs_nomenclatures" USING gin ("code" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "customs_nomenclatures_description_trgm_idx" ON "customs_nomenclatures" USING gin ("description" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "products_productName_idx" ON "products" USING btree ("product_name");--> statement-breakpoint
CREATE INDEX "products_upperName_idx" ON "products" USING btree (upper("product_name"));--> statement-breakpoint
CREATE INDEX "products_productName_trgm_idx" ON "products" USING gin ("product_name" gin_trgm_ops);