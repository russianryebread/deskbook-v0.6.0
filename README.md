# Deskbook

Deskbook indexes company knowledge in PostgreSQL. A Laravel Rust API applies workspace rules before sending context to a model. Chat, MCP, and SDK queries share the same retrieval and audit path.

## Local setup

Use Rust 1.99 or newer, Node 22.13 or newer, npm, and a running PostgreSQL database. From the repo root, set `DATABASE_URL`, `APP_ENV=local`, and a Laravel `APP_KEY` in the ignored `.env` file. Generate a key with `openssl rand -base64 32` and prefix it with `base64:`. The database user needs permission to create the tables in [schema.sql](schema.sql).

```sh
npm ci
npm run build
cargo build --locked
./serve seed
./serve
```

Run the seed command **once** on a fresh development database. It creates workspace `demo`, the accounts from [LOGIN.md](LOGIN.md), five documents, sample grants, and sample conversations. The credentials are public test fixtures. Keep the seeded server on loopback. To restart an existing workspace run only `./serve`. The wrapper uses in-memory Laravel middleware settings and stores Deskbook session hashes in PostgreSQL.

Open [Deskbook](http://127.0.0.1:8000). To add a separate workspace, supply `ORG`, `EMAIL`, and `PASSWORD` through your shell environment and run `./serve create`. Use lowercase workspace slugs with letters, digits and hyphens. Passwords must be 10–72 bytes. A new workspace has no grants.

## Try an access decision

1. Sign in as the demo admin. In **Knowledge**, import a Markdown file with a unique title or paste text. A repeated source and title updates the existing document.
2. In **Chat**, ask about a distinctive term. The demo includes an admin grant. Without a grant, the model receives nothing.
3. In **Governance**, create a deny rule for admin → Deskbook → Markdown with that term in the query condition. Ask again.
4. Open **Traces**, select the turn, and inspect the candidate titles, ranks, classifications, matching rules, selected text, model and answer. Remove the temporary rule when finished.

## Governance and retrieval

- Access requires an explicit allow. All fields in a rule must match. The optional query condition is a case-insensitive substring. A matching deny wins. Use classification and ownership for confidentiality because users control their wording.
- Internal documents are staff-only. Customer documents require an exact authenticated owner email or an admin. Public documents still require a grant. Anonymous requests always use the Chatbot identity.
- Admins manage documents, members, and rules. Analysts and admins have privileged access to full workspace traces, including historical context. Give these roles only to trusted auditors. Executives see aggregate activity. Other members see their own conversations. Removing a document or grant leaves audit history intact.
- Each question runs an independent English full-text search. PostgreSQL ranks up to 100 candidates. Mixed letter and number identifiers such as DB-2048 must match exactly. Up to four permitted excerpts of 800 characters each enter the context. Thread IDs group turns for inspection. Prior turns are excluded from model input.
- The dashboard and conversation viewer load the latest 500 relevant requests. The database retains older events. This release has no automatic audit retention or deletion policy.

## Connect a site and model

Set workspace-specific environment values and restart. For a workspace called `north-team`, the prefix is `DESK_NORTH_TEAM_`.

| Demo variable | Purpose |
| --- | --- |
| `DESK_DEMO_SITE` | Operator-approved HTTPS root, for example `https://docs.example.com/help/` |
| `DESK_DEMO_AI_URL` | Full OpenAI-compatible chat completions URL |
| `DESK_DEMO_AI_MODEL` | Model identifier |
| `DESK_DEMO_AI_KEY` | Optional bearer secret |

Select **Apps → Sync website**. A manual sync follows up to 12 URLs on the same origin under the root path, ignores redirects, and extracts static HTML. Imported pages default to internal on each sync. Review classifications after syncing. Pages removed upstream require manual removal. Use a trusted root and respect site permissions.

With no model URL, Deskbook returns local excerpts with source titles. With a URL, the configured service receives the question and approved context. Other protocols need a compatible adapter. Use a provider approved for the workspace's data.

## API and MCP

Send JSON to the following routes. Pass `Authorization: Bearer <token>` except for login and public chat. Sessions and issued app tokens expire after eight hours.

| Method and path | JSON fields or behavior |
| --- | --- |
| POST /api/login | `org`, `email`, `password` → `token` |
| GET /api/state | Role-filtered workspace and history |
| POST /api/query | `query`, optional `thread` → answer, source titles, status and thread |
| POST /api/public/chat | `org`, `query`, optional `thread` for anonymous access |
| POST /api/documents | `source`, `title`, `body`, `scope`, customer `owner` if applicable |
| POST /api/sync | `{"source":"Website"}` |
| POST /api/rules | `name`, `source`, `role`, `app`, `effect` (allow or deny), optional `contains` |
| POST /api/remove-rule or /api/remove-document | `id` |
| POST /api/members | `email`, `role`, `password` |
| POST /api/tokens | `app` |
| POST /api/logout | Empty object revokes the submitted bearer token |

In **Apps**, create an MCP token. Configure a client supporting bearer headers and JSON over HTTP with `http://127.0.0.1:8000/api/mcp`. The endpoint supports initialization, ping, tool listing and the `ask` tool with `query` and optional `thread`. It does not implement OAuth or SSE.

### TypeScript plugins

Import [sdk/index.ts](sdk/index.ts) in a server-side TypeScript project. Admins can mint an ingestion token named `Import/Handbook` and a separate interface token named `Helpdesk`. Ingestion tokens can only write internal documents under their own source. Interface tokens inherit the issuing member's role. Issue tokens per principal and scope rules to the app.

```ts
const importer = new Deskbook(origin, importToken)
await importer.ingest({
  async *read() {
    yield { title: "Leave policy", body: "Request leave through People Operations." }
  }
})
const helpdesk = new Deskbook(origin, interfaceToken)
const result = await helpdesk.ask("How do I request leave?")
```

## Development and tests

The React frontend uses Tailwind CSS and [shadcn/ui preset b5ptVdv1Wq](https://ui.shadcn.com/create?preset=b5ptVdv1Wq). Its Base Rhea components live in `src/components/ui`. The theme and Figtree and Oxanium fonts are in `src/index.css`. Rebuild assets with `npm run build` and reload. Rebuild Rust with `cargo build` and restart the server after backend changes.

```sh
cargo test
cargo clippy --all-targets -- -D warnings
npm test
npm run build
node tests/smoke.mjs
node tests/browser.mjs
```

The last two commands expect the local demo running on port 8000 with default fixtures. The browser test uses installed Google Chrome through Playwright. Tests add audit entries and temporarily create a rule and document. For separate storage set `DESK_PREVIEW=1` during both seeding and serving to use the `desk_preview` schema.

This is a local first release. Before external deployment, replace demo credentials, add TLS, abuse controls for login and anonymous requests, a token management process, and an audit retention policy. Slack, Confluence, Salesforce and automated alerts are outside the first release.
