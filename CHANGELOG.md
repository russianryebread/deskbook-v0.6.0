# Deskbook changelog

## 2026-12-12 · Workspace controls

- Added nested AND, OR and NOT conditions, restrictive child paths, rule editing, simulation, version history and rollback. Denials win over applicable grants.
- Added document metadata and conditions for individual documents, roles, groups, members, sources, classifications, requesting apps and query text.
- Added a guided app installer with templates, custom SDK connections, activation, role permissions, assigned grants and per-installation activity.
- Added independently scheduled websites with editable crawl limits, depth and wildcard filters, manual sync and error history. Schedules default to 24 hours.
- Added chat settings for OpenAI-compatible and Anthropic-compatible model connections, encrypted credentials, connection tests, model defaults, context budgets and generation settings.
- Added profiles, membership editing and removal, suspension, session revocation, custom roles with no initial permissions, individual capabilities and user-defined groups.
- Replaced the flat trace list with a conversation inbox, threaded turns and a right-side response drawer showing governance decisions, retrieved text and citations.
- Scoped new custom app tokens to active installations. Existing custom API clients need a matching installation and a fresh token. Built-in MCP remains available to chat users.

## 2026-12-12 · Initial release

- Introduced a Laravel Rust and PostgreSQL workspace with tenant-scoped access, Markdown and website ingestion, full-text retrieval and default-deny governance.
- Added chat, public queries, MCP, REST endpoints, a TypeScript SDK and trace history.
- Added the shadcn/ui workspace using preset b5ptVdv1Wq, local demo accounts and fixtures, dashboard metrics and browser and API tests.

## 2026-12-12 · Knowledge browser, import filters and OpenRouter

- Moved model administration from Chat to admin-only Settings. Added a searchable OpenRouter catalog with editable model IDs that survive refreshes and catalog outages.
- Added stable workspace-unique slugs and top-level Knowledge groups for ingestion apps. Existing installations and documents are grouped at startup.
- Added ordered page, heading, CSS class, common PII, literal replacement and regex filters with a sample preview. Changes apply on the next import or sync.
- Added manual group trees, breadcrumbs, multi-selection, rename, duplicate, move, delete, and drag-and-drop. Managed groups reject drops. Copying from one requires an independent snapshot confirmation.
- Added group tags, categories and governance conditions for Knowledge groups and descendants. Snapshots retain attribution and must pass the source and destination checks.

## 2026-12-12 · Trace links and MCP administration

- Added shareable URLs for workspace pages, individual requests and their decision details. Older trace links load by ID after the request leaves the latest 500 events.
- Condensed Traces into a conversation list and reading pane. Decision details can overlay the thread or dock alongside it with a draggable, keyboard-adjustable divider.
- Added a separate admin MCP token in Apps. Agents can inspect retrieval decisions, simulate draft governance rules and publish version-checked changes. Existing MCP tokens retain their original access.
