# Deskbook 1.0

## Product Brief

Deskbook a multi-tenant data governance and visibility platform. Its purpose is to ingest, index, and easily surface an organization's data to authorized people who need it.

## First release

The first release covers Markdown and website ingestion, governed chat, MCP, a TypeScript SDK, and conversation traces. The admin workspace uses the [shadcn/ui preset b5ptVdv1Wq](https://ui.shadcn.com/create?preset=b5ptVdv1Wq) with Base Rhea components, Mist colors, Figtree, Oxanium, and Tabler icons. See [README.md](README.md) for local setup and access rules.

Slack, Confluence, Salesforce, voice, and automated alerts remain future extensions in the broader product brief below.

## Technical Architecture
- [Laravel Rust](https://laravel.com/rust/docs) - Start project with scaffold `laravel new deskbook`
- PostgreSQL
- RAG
- Tailwind CSS / shadcn/ui (https://ui.shadcn.com/create?preset=b5ptVdv1Yw)
- AI backend, which is pluggable and vendor free. You can swap in any AI provider, without a loss of functionality
- This is a platform: A small core, supporting a robust two-way plugin architecture:
  - Built-in and custom "ingestion" apps that can connect to and ingest knowledge from any platform, knowledge base, website, or API:
    - Slack
    - Confluence
    - Salesforce
    - Markdown import
    - Website-spidering
  - 1st-party custom "interface" apps that can expose data in the correct way, to the correct people:
    - MCP for querying through Claude/GPT
    - Chatbot (https://ui.shadcn.com/docs/ai-elements/base/chat)
    - Salesforce "agent assist" App
    - Slack @mention deskbook
    - Internal data viz reporting and alerting app
- Typescript SDK for ingestion and interface apps
- RESTful API

### Built-in Apps
- "Create app" is a guided flow for both "ingestion" and "interface" apps. Each installation has independent configuration, status, history and permissions. These can be modified and changed at any time.
- There are several built-in apps, which have unique properties:
  - Website sync
    - allow any number of websites with editable URLs, independent recurring schedules defaulting to 24 hours, configurable page/link limits and recursion depth, include/exclude URL patterns, manual sync, crawl history and errors. Spider content into Knowledge, using the app's install slug. (must be url-safe)
  - Chatbot
    - provide a settings UI for OpenAI-compatible and Anthropic-compatible inference backends, custom endpoints, encrypted keys, model selection, connection tests, default model, context limits and generation parameters.
  - REST Client
    - This should expose a way to connect to a generic REST endpoint, with custom headers and auth, so that you can ingest knowledge from any API.

#### Ingestion Apps
Ingestion apps pull data into deskbook. These apps scrape, poll, listen, parse, munge, and sanitize data that becomes the knowledge which Deskbook provides to the end-users. The ingestion engine provides a robust set of 

#### Interface Apps
Interface apps are how most end users interact with deskbook (deskbook admins excluded). Chatbots, Salesforce Agent Guidance, Slack Knowledge retrieval with @mentions.

## Functionality
Company data is ingested, parsed, and indexed, so that it is searchable and able to be expose it through "interface" apps: MCP, AI chatbots, Voice, or any outlet the customer can builds through a supplied SDK, API, and flexible app architecture.

This data is mostly ingested by apps: website scrapers, Confluence connectors, etc. This data comes into it's own top-level group in knowledge, governed by its own set of governance.

Data is governed by strict rules (default is no data exposed) and logic flows that can be graphically built and inspected.

Detailed data traces show exactly who got what information in what conversation, as well as showing exactly why that data was surfaced for that particular user.

## Data Storage
All data which is ingested into and stored in Deskbook, shows up here. This interface looks like Macintosh Finder or Windows Explorer, as a folder/tree list structure. Top-level groups are created automatically by ingestion apps. All groups can have custom governance rules applied to them on a per-group basis. Sub groups can have custom governance rules that restrict further. You can drill down into or drag knowledge around for organization. You cannot drag information into app groups, but you can drag them from app groups to manual groups (it creates a copy)

You are able to manually create groups as well, when importing loose documents, or for organization purposes. 

## Data Governance
Data governance is a huge part of this app. Deskbook allows you to build granular nested decision trees with AND, OR, NOT and progressively restrictive paths. Children cannot broaden parent access. Sibling paths are kept independent, with default deny and explicit denials taking precedence within their applicable scope. Include conditions for roles, groups, members, sources, documents, metadata and requesting apps. Include a pre-publish user/query simulator, version history and rollback.

The data needs to be governed by very strict rules about who can access what, internal data is not able to be accessed by customers, and customer data is not allowed to be accessed by unauthenticated, anonymous visitors.

The context data fed into the RAG needs to be expertly guided by business rules set up by the organization (since every org structure is different), and context space is limited.

Logic guides the RAG so the context the agent receives is limited and targeted to the query, and within governance rules. To achieve that, there needs to be tooling and logic around how data is seen by the AI.

Governance rules are versioned so you can make changes at any time, and roll back to previous version

Governance rules are scoped, so you can create a ruleset, and 

## Data-flow Tracing / Auditing
Deskbook has a deeply robust set of tooling for the org admins to trace and audit why a particular set of data was sent to the model and agent, and see the flow of logic and data from start to finish. The data flows are threaded like a chat or forum, for ease of visual parsing, and each data response should have a detailed sidebar panel that shows which app, data rule, logic flow, or governance changed the response.

### Trace UI
Inbox-style conversation list and threaded conversation view.

Clicking on a knowledge response, opens a right-side overlay drawer about one-half of the screen showing retrieval decisions, governance path, model context and citations. Use (https://ui.shadcn.com/docs/components/base/trace) This overlay is also dock-able to make this screen very flexible. The left conversation chooser column width should be adjustable, and then the conversation itself, then clicking on a response opens the detailed view where you can see the governance rules, the knowledge, the tool calls, the whole flow of what happened to get the response that was given. This is the most important part for troubleshooting how data flowed to the user, if someone needs to see why the user did or did not see data they expected.

## UI
The core of Deskbook has a minimal user interface, as it is mostly a tool that just works silently and headlessly in the application which the user spends most of their time.

## User Management
Add edit/remove, names, profiles, account details, granular permissions, custom roles AND user-defined groups. Include suspension and session revocation. Members should be able to be grouped, and in an easy-to-use table.

## Example Personas (use cases)
- Data admin: Sees all the apps and data flows
- Company Exec: Data viz dashboards to see where data is flowing.
- Data Analyst: trace why customer wasn't able to complete a purchase in traces view.
- Manager: @mentions deskbook in Slack to see what company PTO policies are.
- Customer Service Rep: in Salesforce, deskbook plugin surfaces all the customer details: exactly what the customer ordered, when, and what warranty options are available, based on their geographical location.
- Customer: asks public chatbot about his pending order with the company, then pivots to ask if the company has another product available. The ai agent can add context in to become a sales expert as well as provide order details.
