CREATE TABLE "agent_browser_contexts" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"browserbase_context_id" text NOT NULL,
	"browserbase_session_id" text,
	"last_activity_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "agent_browser_contexts_browserbase_context_id_unique" UNIQUE("browserbase_context_id")
);
--> statement-breakpoint
ALTER TABLE "agent_browser_contexts" ADD CONSTRAINT "agent_browser_contexts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;