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
