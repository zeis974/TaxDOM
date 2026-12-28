CREATE TABLE "categories" (
	"category_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"category_name" varchar NOT NULL,
	"tax_id" uuid NOT NULL,
	"nomenclature_code" varchar(10),
	CONSTRAINT "categories_category_name_unique" UNIQUE("category_name")
);
--> statement-breakpoint
CREATE TABLE "customs_duty_rates" (
	"measure_id" varchar(40) NOT NULL,
	"territory" varchar(10) NOT NULL,
	"domain" varchar(20) NOT NULL,
	"measure_type" varchar(10) NOT NULL,
	"attach_prefix" varchar(10) NOT NULL,
	"cana" varchar(10),
	"country" varchar(10),
	"excluded_countries" varchar,
	"rate" numeric(10, 3),
	"raw_rate" text,
	"tax_code" varchar(20),
	"legal_base" varchar,
	"start_date" date,
	"end_date" date,
	"crawled_at" date NOT NULL,
	"updated_at" timestamp with time zone,
	CONSTRAINT "customs_duty_rates_measure_id_territory_pk" PRIMARY KEY("measure_id","territory")
);
--> statement-breakpoint
CREATE TABLE "customs_nomenclatures" (
	"code" varchar(10) PRIMARY KEY NOT NULL,
	"parent_code" varchar(10),
	"description" text NOT NULL,
	"alinea" smallint NOT NULL,
	"type" smallint NOT NULL,
	"chapter" smallint NOT NULL,
	"valid_at" date NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "origins" (
	"origin_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"origin_name" varchar NOT NULL,
	"available" boolean DEFAULT true NOT NULL,
	"is_eu" boolean DEFAULT false NOT NULL,
	CONSTRAINT "origins_origin_name_unique" UNIQUE("origin_name")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"product_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"product_name" varchar NOT NULL,
	"category_id" uuid NOT NULL,
	"origin_id" uuid NOT NULL,
	"territory_id" uuid NOT NULL,
	"available" boolean DEFAULT true NOT NULL,
	"nomenclature_code" varchar(10),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "rita_sync_runs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"started_at" timestamp with time zone DEFAULT now(),
	"finished_at" timestamp with time zone,
	"chapter" smallint,
	"rows_imported" integer,
	"status" varchar(20) DEFAULT 'running' NOT NULL,
	"error_message" text
);
--> statement-breakpoint
CREATE TABLE "taxes" (
	"tax_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tva" numeric(10, 2) NOT NULL,
	"om" numeric(10, 2) NOT NULL,
	"omr" numeric(10, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "template_products" (
	"template_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	CONSTRAINT "template_products_template_id_product_id_pk" PRIMARY KEY("template_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "templates" (
	"template_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"template_name" varchar NOT NULL,
	CONSTRAINT "templates_template_name_unique" UNIQUE("template_name")
);
--> statement-breakpoint
CREATE TABLE "territories" (
	"territory_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"territory_name" varchar NOT NULL,
	"available" boolean DEFAULT true NOT NULL,
	CONSTRAINT "territories_territory_name_unique" UNIQUE("territory_name")
);
--> statement-breakpoint
CREATE TABLE "transporter_fee_rules" (
	"rule_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"transporter_id" uuid NOT NULL,
	"min_amount" numeric(12, 2),
	"max_amount" numeric(12, 2),
	"is_individual" boolean,
	"origin_is_eu" boolean,
	"fee" numeric(12, 2) NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transporter_flow_edges" (
	"edge_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"transporter_id" uuid NOT NULL,
	"source_node_id" uuid NOT NULL,
	"target_node_id" uuid NOT NULL,
	"source_handle" varchar(10),
	"edge_label" varchar
);
--> statement-breakpoint
CREATE TABLE "transporter_flow_nodes" (
	"node_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"transporter_id" uuid NOT NULL,
	"node_type" varchar(20) NOT NULL,
	"position_x" integer NOT NULL,
	"position_y" integer NOT NULL,
	"node_data" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transporters" (
	"transporter_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"transporter_name" varchar NOT NULL,
	"available" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_tax_id_taxes_tax_id_fk" FOREIGN KEY ("tax_id") REFERENCES "public"."taxes"("tax_id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_categories_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("category_id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_origin_id_origins_origin_id_fk" FOREIGN KEY ("origin_id") REFERENCES "public"."origins"("origin_id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_territory_id_territories_territory_id_fk" FOREIGN KEY ("territory_id") REFERENCES "public"."territories"("territory_id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "template_products" ADD CONSTRAINT "template_products_template_id_templates_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("template_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "template_products" ADD CONSTRAINT "template_products_product_id_products_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("product_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "transporter_fee_rules" ADD CONSTRAINT "transporter_fee_rules_transporter_id_transporters_transporter_id_fk" FOREIGN KEY ("transporter_id") REFERENCES "public"."transporters"("transporter_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "transporter_flow_edges" ADD CONSTRAINT "transporter_flow_edges_transporter_id_transporters_transporter_id_fk" FOREIGN KEY ("transporter_id") REFERENCES "public"."transporters"("transporter_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "transporter_flow_edges" ADD CONSTRAINT "transporter_flow_edges_source_node_id_transporter_flow_nodes_node_id_fk" FOREIGN KEY ("source_node_id") REFERENCES "public"."transporter_flow_nodes"("node_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "transporter_flow_edges" ADD CONSTRAINT "transporter_flow_edges_target_node_id_transporter_flow_nodes_node_id_fk" FOREIGN KEY ("target_node_id") REFERENCES "public"."transporter_flow_nodes"("node_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "transporter_flow_nodes" ADD CONSTRAINT "transporter_flow_nodes_transporter_id_transporters_transporter_id_fk" FOREIGN KEY ("transporter_id") REFERENCES "public"."transporters"("transporter_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "categories_taxID_idx" ON "categories" USING btree ("tax_id");--> statement-breakpoint
CREATE INDEX "customs_duty_rates_attachPrefix_idx" ON "customs_duty_rates" USING btree ("attach_prefix");--> statement-breakpoint
CREATE INDEX "customs_duty_rates_territory_idx" ON "customs_duty_rates" USING btree ("territory");--> statement-breakpoint
CREATE INDEX "customs_nomenclatures_parentCode_idx" ON "customs_nomenclatures" USING btree ("parent_code");--> statement-breakpoint
CREATE INDEX "customs_nomenclatures_chapter_idx" ON "customs_nomenclatures" USING btree ("chapter");--> statement-breakpoint
CREATE INDEX "products_categoryID_idx" ON "products" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "products_originID_idx" ON "products" USING btree ("origin_id");--> statement-breakpoint
CREATE INDEX "products_territoryID_idx" ON "products" USING btree ("territory_id");--> statement-breakpoint
CREATE INDEX "products_nomenclatureCode_idx" ON "products" USING btree ("nomenclature_code");--> statement-breakpoint
CREATE INDEX "fee_rules_transporterID_idx" ON "transporter_fee_rules" USING btree ("transporter_id");--> statement-breakpoint
CREATE INDEX "flow_edges_transporterID_idx" ON "transporter_flow_edges" USING btree ("transporter_id");--> statement-breakpoint
CREATE INDEX "flow_nodes_transporterID_idx" ON "transporter_flow_nodes" USING btree ("transporter_id");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");