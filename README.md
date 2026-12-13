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

Run the seed command **once** on a fresh development database. It creates workspace `demo`, the accounts from [LOGIN.md](LOGIN.md), five documents, sample grants, and sample conversations. The credentials are public test fixtures. The schema migration runs at startup, assigns existing pages stable keys and backfills their group links. Do not reseed. Keep the seeded server on loopback. To restart an existing workspace run only `./serve`. The wrapper uses in-memory Laravel middleware settings and stores Deskbook session hashes in PostgreSQL.

Open [Deskbook](http://127.0.0.1:8000). To add a separate workspace, supply `ORG`, `EMAIL`, and `PASSWORD` through your shell environment and run `./serve create`. Use lowercase workspace slugs with letters, digits and hyphens. Passwords must be 10–72 bytes. A new workspace has no grants.

## Try an access decision

1. Sign in as the demo admin. In **Knowledge**, import a Markdown file with a unique title or paste text. A repeated source and title updates the existing document.
2. In **Chat**, ask about a distinctive term. The demo includes an admin grant. Without a grant, the model receives nothing.
3. In **Governance**, create a deny rule for admin → Deskbook → Markdown with that term in the query condition. Ask again.
4. Open **Traces**, select the turn, and inspect the candidate titles, ranks, classifications, matching rules, selected text, model and answer. Remove the temporary rule when finished.

## Governance and retrieval

- Access requires an explicit allow. All root filters must match. Additional conditions support AND, OR, and single-child NOT. Conditions in a branch narrow its ancestors. Each sibling is evaluated independently. Only matching leaves decide access, with a deny inherited down its branch. Assigned grants constrain both the requesting interface and the ingestion source. These assignments never suppress denials. The optional query condition is a case-insensitive substring. A matching deny wins. Use classification and ownership for confidentiality because users control their wording.
- Internal documents are staff-only. Customer documents require an exact authenticated owner email or an admin. Public documents still require a grant. Anonymous requests always use the Chatbot identity.
- Admins manage documents, members, and rules. Analysts and admins have privileged access to full workspace traces, including historical context. Give these roles only to trusted auditors. Executives see aggregate activity. Other members see their own conversations. Removing a document or grant leaves audit history intact.
- Each question runs an independent English full-text search. PostgreSQL ranks up to 100 candidates. Mixed letter and number identifiers such as DB-2048 must match exactly. By default up to four permitted excerpts of 800 characters each enter the context. Model settings allow 1–32 excerpts. Thread IDs group turns for inspection. Prior turns are excluded from model input.
- The dashboard and conversation viewer load the latest 500 relevant requests. The database retains older events. This release has no automatic audit retention or deletion policy.

## Publish and inspect policies

Choose **Governance → New rule** or **Edit**. Select the root filters and add conditions and branches. Source, role, group, app, email and document selectors are exact matches. Document metadata uses a JSON object with string values, for example `{"region":"west"}`. Before publishing, run a test query as an active member or Guest. Simulation substitutes the draft into the live rule set, evaluates the same candidates and permissions, and skips model calls and audit writes. Version history restores the entire policy set as a new version. It leaves membership and app settings unchanged.

**Traces** groups the most recent turns by user, app and thread. Select an answer to inspect its saved rule paths, ranking, classifications, context and citations. A historical decision remains visible after the responsible rule changes.

## Roles and groups

Admins can define roles and groups in **Members**. Add people to groups in the member editor. Groups are policy conditions. Custom roles begin empty. Additional member capabilities are additive, except on customer accounts. The email is the fixed account identifier. Edit another member to change their profile, role, groups, grants or password. Edits and suspension revoke sessions and app tokens. Suspension prevents new logins. Role permissions are reloaded on each authenticated request.

| Capability | Access |
| --- | --- |
| chat | Send queries and issue permitted interface tokens |
| internal | Pass the internal classification check, subject to policy |
| knowledge | Read and manage all source documents |
| governance | Manage policies and simulate access |
| reports | Workspace aggregates |
| traces | Full conversations and decision records |
| apps | Manage ingestion and interface installations. Model administration is reserved for workspace admins. |
| members | Manage customer accounts. Admins manage staff, roles and groups |

## Install apps and websites

Use **Apps → Create app**. Choose ingestion (Website, Markdown or Custom) or interface (Chat, MCP or Custom). A custom integration runs in your SDK client. Its optional health URL receives a GET during testing. Local templates validate their configuration without contacting a remote platform. Choose roles allowed to issue tokens and optional grants, test the connection, and activate. Saving a draft deactivates the installation. Pausing or editing revokes issued installation tokens. Installation names are stable identities. Tokens use the issuing member's permissions. The built-in chat identity is Deskbook.

For each website, enter a root URL, a schedule in hours (default 24), and page, link and depth limits. Depth zero fetches only the root. Use one wildcard pattern per line against the path or full URL. Exclusions prevent fetching. Includes filter indexed pages and permit traversal through intermediate pages. The crawler stays within the root path and origin, skips redirects, reads static HTML and limits each response to 2 MB. A job has a 30-minute timeout and a 64 MB text budget. Only sync sites you have permission to process.

Activate, then select **Sync now** for immediate indexing. The server checks every 30 seconds for due sites. Each run advances the next due time and acquires a database lease. Keep the server running for recurring syncs. Open installation history to review the latest 40 activities and page errors. Website content is indexed as internal under the installation name. Refreshing a page replaces its classification and metadata. Use URL exclusions or page filters to remove stale pages on the next sync. A missing or unreachable page alone does not delete indexed content. Existing environment-only website roots should be entered as installations.

## Organize Knowledge

Ingestion apps own top-level groups, each with a stable `#/knowledge/<slug>` link. Choose a unique lowercase slug when creating an import or let Deskbook generate it. Interface apps and models do not create groups. Markdown files and SDK uploads use the installation as the source. For manual Markdown, choose a destination in the import dialog.

Use **New group** to create a top-level or nested manual group. Expand a branch in the tree or use the breadcrumbs. Select pages and groups with checkboxes or Ctrl/Cmd-click. Shift-click selects a range. The selection toolbar offers rename, duplicate, move, and delete. Deleting a manual group removes its descendants. Markdown is the built-in upload destination and cannot be deleted.

- Dragging between manual groups moves the selection. Dropping into any app group is prohibited.
- App-managed pages and groups can be copied into manual groups after confirmation. The original stays in place. Copies are independent, read-only snapshots with source attribution. Later imports, filters and syncs do not rewrite them. Remove copies separately if required.
- Retrieval checks the snapshot destination and its original document and group restrictions. Both must permit a response. Copying cannot bypass a source denial. Existing audit records are retained.
- **Group details** edits tags and a category. In **Governance**, add a condition for a Knowledge group (includes all descendants), a Knowledge tag, or a category. Tags and category match the page's containing group. Member groups are separate identity conditions. Changes to organizational tags or placement can affect access, so grant Knowledge management carefully.

## Filter imports

In an ingestion installation, open **Filters**. Add rules and reorder them with the arrows. Use **Preview filters** to inspect sample text or HTML before activation. Website class removal strips the element, descendants and links before text extraction. Other filters run in list order.

- Exclude a page by matching its title, URL or content. Choose contains, exact, wildcard or regex.
- Remove headings by level or text. Optionally remove the entire section through the next equal or higher heading.
- Redact common email, phone, US SSN, card-like and IPv4 patterns. Pattern matching can miss sensitive information or mask unrelated text. Check results before granting access.
- Replace literal text or Rust regex matches. Replacement strings are literal. Leave the replacement empty to remove matches.

Changes apply on the next import or sync. Page exclusions can remove existing pages from that installation. HTML class removal requires refetching the HTML. Text removed by an earlier filter can only be recovered by importing the original again. Keep copies of source files if needed.

## Configure inference

Only workspace admins can use **Settings → Chat models → Add model**. The Apps capability alone does not allow model settings, testing, activation, defaults or catalog access. Choose OpenAI-compatible chat completions, Anthropic-compatible messages, or OpenRouter. Configure the model ID, context excerpts, output tokens, temperature and top P.

OpenRouter uses a fixed chat completions endpoint. Deskbook loads the [public models catalog](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties) through the server. Search by provider, name or model ID. Select a suggestion or enter any model ID. Refresh preserves what you typed. Save a draft even if the catalog is unavailable. Activating a model still requires a successful inference test.

The Anthropic adapter sends temperature when top P is 1 and otherwise sends top P alone. Tests send a synthetic question without workspace documents. Activate and select **Set default** to use the model. Confirm that the service is approved to process workspace data.

Connection credentials are encrypted with AES-256-GCM using a workspace-specific key derived from the server's `APP_KEY`. Keep it stable and private. Keys are never sent back to the browser. Use the dedicated credential field, never URL parameters. Changing an endpoint with a stored credential requires re-entry or clearing. Public endpoints require HTTPS. For trusted internal or local providers, the server operator can set `DESK_TRUSTED_ORIGINS` to comma-separated exact origins. This exception applies across workspaces, so restrict it carefully.

Without an active default the server falls back to `DESK_DEMO_AI_URL`, `DESK_DEMO_AI_MODEL` and `DESK_DEMO_AI_KEY` for demo or the corresponding uppercase workspace prefix with hyphens replaced by underscores. With no configured URL, Deskbook returns local excerpts.

## API and MCP

Send JSON to the following routes. Pass `Authorization: Bearer <token>` except for login and public chat. Sessions and issued app tokens expire after eight hours.

| Method and path | JSON fields or behavior |
| --- | --- |
| POST /api/login | `org`, `email`, `password` → `token` |
| GET /api/state | Role-filtered workspace and history |
| POST /api/query | `query`, optional `thread` → answer, source titles, status and thread |
| POST /api/public/chat | `org`, `query`, optional `thread` for anonymous access |
| POST /api/documents | `source`, `title`, `body`, `scope`, customer `owner` if applicable |
| POST /api/organize | `operation` (create, rename, transfer, duplicate, delete), `folders` (slugs), `pages` (IDs), optional `name`, `target` and `snapshot` confirmation |
| POST /api/knowledge-group | `slug`, `category` and `tags` |
| POST /api/filter-preview | `filters`, `html` and `sample` with title, body and optional metadata |
| POST /api/openrouter-models | Empty object returns catalog suggestions to admins |
| POST /api/sync | `{"id":123}` with an active website installation ID |
| POST /api/rules | `name`, `source`, `role`, `app`, `effect` (allow or deny), optional `contains` |
| POST /api/simulate | `email`, `app`, `query`, optional `draft` policy |
| POST /api/rollback | Snapshot `id`, optional optimistic `version` |
| POST /api/install, /api/test-install | Installation configuration. Use `id` to edit |
| POST /api/default, /api/pause | Installation `id` |
| POST /api/directory, /api/remove-entry | `kind` (role or group), `name`, optional `permissions` |
| POST /api/suspend, /api/revoke, /api/remove-member | `email`, plus boolean `suspended` for suspension |
| POST /api/remove-rule or /api/remove-document | `id` |
| POST /api/members | `email`, `role`, `password` |
| POST /api/tokens | `app`, optionally `admin: true` for workspace administrators issuing a dedicated MCP admin token |
| POST /api/trace | Event `id` in the authenticated workspace. Requires trace access. |
| POST /api/logout | Empty object revokes the submitted bearer token |

### Trace links and MCP administration

Open `#/traces/123` to select request 123 or `#/traces/123/details` to inspect its decision path. Links work beyond the latest 500 requests. Recipients must sign in to the same workspace and have trace access.

Connect a JSON-over-HTTP MCP client to `http://127.0.0.1:8000/api/mcp` with a bearer token from **Apps**. The server supports initialization, ping and tool discovery. It does not implement OAuth or SSE. **Built-in MCP token** exposes `ask` with a required `query` and optional `thread`.

Workspace administrators can choose **Admin MCP token** for a separate set of tools. This credential can read sensitive historical context and change live rules. The server rechecks the issuing member’s admin role on each request. Revoke the token with `POST /api/logout` using its bearer header and an empty JSON object.

1. Call `admin_traces` for the latest 100 summaries. Pass the numeric `id` to inspect one request’s candidates, retrieval decisions and context.
2. Call `admin_rules` for the current rules and their shared `version`.
3. Call `admin_simulate` with the original `email`, `app` and `query`. Repeat with a proposed rule in `draft` and compare sources. Include the rule’s `id` when testing an edit. Simulation uses current knowledge and permissions.
4. To publish, send the complete draft fields and `version` at the top level of `admin_publish_rule`. Omit `id` only for a new rule. If the version has changed, fetch the rules again and review the proposed change against them.

### TypeScript plugins

Import [sdk/index.ts](sdk/index.ts) in a server-side TypeScript project. Activate separate installations named `Handbook` (ingestion) and `Helpdesk` (interface). Issue a token from each installation. Ingestion tokens can only write internal documents under their own source. Interface tokens inherit the issuing member's role. Issue tokens per principal and scope rules to the app.

```ts
import { Deskbook } from "./sdk/index"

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
node tests/routes.mjs
node tests/admin-mcp.mjs
```

The last four commands expect the local demo running on port 8000 with default fixtures. The browser test uses installed Google Chrome through Playwright. Tests add audit entries and temporarily create a rule and document. For separate storage set `DESK_PREVIEW=1` during both seeding and serving to use the `desk_preview` schema.

For full integration coverage, use an isolated local preview. Seed the preview once if it is empty. Run the following in separate terminals with the fixture port free. Tests create sample members, installations and audit entries in preview. The scheduled test uses session-private PostgreSQL tables based on the migrated public schema.

```sh
DESK_PREVIEW=1 DESK_ADDR=127.0.0.1:8137 DESK_TRUSTED_ORIGINS=http://127.0.0.1:8138 ./serve
```

```sh
DESK_TRUSTED_ORIGINS=http://127.0.0.1:8138 cargo test -- --include-ignored
node tests/workspace.mjs
node tests/knowledge.mjs
node tests/editors.mjs
node tests/explorer.mjs
# Live public catalog only, followed by simulated failure and empty results
node tests/catalog.mjs
```

This is a local first release. Before external deployment, replace demo credentials, add TLS, abuse controls for login and anonymous requests, a token management process, and an audit retention policy. Slack, Confluence, Salesforce and automated alerts are outside the first release.
