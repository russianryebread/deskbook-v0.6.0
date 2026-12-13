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
