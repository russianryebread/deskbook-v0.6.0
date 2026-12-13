CREATE TABLE IF NOT EXISTS desk_members(
 org text, email text, role text NOT NULL, secret text NOT NULL,
 PRIMARY KEY(org,email));
CREATE TABLE IF NOT EXISTS desk_sessions(
 digest text PRIMARY KEY, org text, email text, app text NOT NULL,
 expires timestamptz DEFAULT now()+interval '8 hours',
 FOREIGN KEY(org,email) REFERENCES desk_members ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS desk_docs(
 id bigserial PRIMARY KEY, org text NOT NULL, source text NOT NULL, title text NOT NULL,
 body text NOT NULL, scope text NOT NULL, owner text NOT NULL,
 search tsvector GENERATED ALWAYS AS (to_tsvector('english',title || ' ' || body)) STORED,
 UNIQUE(org,source,title));
CREATE INDEX IF NOT EXISTS desk_search ON desk_docs USING gin(search);
CREATE TABLE IF NOT EXISTS desk_rules(
 id bigserial PRIMARY KEY, org text NOT NULL, policy jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS desk_events(
 id bigserial PRIMARY KEY, org text NOT NULL, actor text NOT NULL,
 created timestamptz DEFAULT now(), detail jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS desk_timeline ON desk_events(org,id DESC);

ALTER TABLE desk_sessions ADD COLUMN IF NOT EXISTS mcp_admin boolean NOT NULL DEFAULT false;
ALTER TABLE desk_members ADD COLUMN IF NOT EXISTS profile jsonb NOT NULL DEFAULT '{}';
ALTER TABLE desk_members ADD COLUMN IF NOT EXISTS suspended boolean NOT NULL DEFAULT false;
ALTER TABLE desk_docs ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS desk_directory(
 org text, kind text, name text, settings jsonb NOT NULL, PRIMARY KEY(org,kind,name));
CREATE TABLE IF NOT EXISTS desk_versions(
 id bigserial PRIMARY KEY, org text NOT NULL, actor text NOT NULL, created timestamptz DEFAULT now(),
 action text NOT NULL, snapshot jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS desk_policy_history ON desk_versions(org,id DESC);
CREATE TABLE IF NOT EXISTS desk_installations(
 id bigserial PRIMARY KEY, org text NOT NULL, name text NOT NULL, kind text NOT NULL,
 config jsonb NOT NULL, credential text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT false,
 is_default boolean NOT NULL DEFAULT false, next_run timestamptz, lease timestamptz,
 UNIQUE(org,name));
CREATE UNIQUE INDEX IF NOT EXISTS desk_default_model ON desk_installations(org) WHERE is_default;
CREATE TABLE IF NOT EXISTS desk_runs(
 id bigserial PRIMARY KEY, org text NOT NULL, installation bigint NOT NULL,
 created timestamptz DEFAULT now(), detail jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS desk_run_history ON desk_runs(org,installation,id DESC);
-- Preserve existing conversations and isolate future accounts that reuse a removed address.
ALTER TABLE desk_members ADD COLUMN IF NOT EXISTS history_start timestamptz NOT NULL DEFAULT '-infinity';
ALTER TABLE desk_members ALTER COLUMN history_start SET DEFAULT now();

CREATE TABLE IF NOT EXISTS desk_knowledge_groups(
 org text NOT NULL, name text NOT NULL, slug text NOT NULL,
 tags text[] NOT NULL DEFAULT '{}', category text NOT NULL DEFAULT '',
 applied_filters jsonb NOT NULL DEFAULT '[]',
 PRIMARY KEY(org,name), UNIQUE(org,slug));
ALTER TABLE desk_docs ADD COLUMN IF NOT EXISTS page_key text;
UPDATE desk_docs SET page_key=encode(sha256(convert_to(title,'UTF8')),'hex') WHERE page_key IS NULL;
ALTER TABLE desk_docs ALTER COLUMN page_key SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS desk_page_identity ON desk_docs(org,source,page_key);
ALTER TABLE desk_docs DROP CONSTRAINT IF EXISTS desk_docs_org_source_title_key;
ALTER TABLE desk_knowledge_groups ADD COLUMN IF NOT EXISTS parent text;
ALTER TABLE desk_knowledge_groups ADD COLUMN IF NOT EXISTS label text;
ALTER TABLE desk_docs ADD COLUMN IF NOT EXISTS folder text;
ALTER TABLE desk_docs ADD COLUMN IF NOT EXISTS provenance jsonb NOT NULL DEFAULT '[]';
CREATE INDEX IF NOT EXISTS desk_folder_pages ON desk_docs(org,folder);
