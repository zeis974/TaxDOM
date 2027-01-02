CREATE TABLE "product_search_choices" (
	"search_id" uuid NOT NULL,
	"choice" varchar(255) NOT NULL,
	"label" text NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "product_search_choices_search_id_choice_pk" PRIMARY KEY("search_id","choice")
);
--> statement-breakpoint
CREATE TABLE "product_searches" (
	"search_id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"search_key" varchar(255) NOT NULL,
	"text" varchar(200) NOT NULL,
	"search_count" integer DEFAULT 1 NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"codes" text[] DEFAULT '{}' NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "product_searches_search_key_unique" UNIQUE("search_key")
);
--> statement-breakpoint
ALTER TABLE "product_search_choices" ADD CONSTRAINT "product_search_choices_search_id_product_searches_search_id_fk" FOREIGN KEY ("search_id") REFERENCES "public"."product_searches"("search_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "product_searches_status_idx" ON "product_searches" USING btree ("status");