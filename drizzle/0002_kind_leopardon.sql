CREATE TABLE "notebook_pages" (
	"id" text PRIMARY KEY NOT NULL,
	"notebook_id" integer NOT NULL,
	"position" integer NOT NULL,
	"template" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "page_elements" (
	"id" text PRIMARY KEY NOT NULL,
	"page_id" text NOT NULL,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"x" integer NOT NULL,
	"y" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notebook_pages" ADD CONSTRAINT "notebook_pages_notebook_id_notebooks_id_fk" FOREIGN KEY ("notebook_id") REFERENCES "public"."notebooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_elements" ADD CONSTRAINT "page_elements_page_id_notebook_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."notebook_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notebook_pages_notebook_id_position_idx" ON "notebook_pages" USING btree ("notebook_id","position");--> statement-breakpoint
CREATE INDEX "page_elements_page_id_position_idx" ON "page_elements" USING btree ("page_id","position");