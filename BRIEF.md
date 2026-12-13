# Deskbook 1.0

## Product Brief

Deskbook a multi-tenant data governance and visibility platform. Its purpose is to ingest, index, and easily surface an organization's data to authorized people who need it.

## First release

The first release covers Markdown and website ingestion, governed chat, MCP, a TypeScript SDK, and conversation traces. The admin workspace uses the [shadcn/ui preset b5ptVdv1Wq](https://ui.shadcn.com/create?preset=b5ptVdv1Wq) with Base Rhea components, Mist colors, Figtree, Oxanium, and Tabler icons. See [README.md](README.md) for local setup and access rules.

Slack, Confluence, Salesforce, voice, and automated alerts remain future extensions in the broader product brief below.

## Technical Architecture
- Laravel Rust (laravel.com/rust/docs)
- PostgreSQL
- RAG
- Tailwind CSS / shadcn/ui (https://ui.shadcn.com/create?preset=b5ptVdv1Wq)
- This is a platform: A small core, supporting a robust two-way plugin architecture:
  - Built-in and custom "ingestion" apps that can connect to and ingest knowledge from any platform, knowledge base, website, or API:
    - Slack
    - Confluence
    - Salesforce
    - Markdown import
    - Website-spidering
  - 1st-party custom "interface" apps that can expose data in the correct way, to the correct people:
    - MCP for querying through Claude/GPT
    - Chatbot
    - Salesforce "agent assist" App
    - Slack @mention deskbook
    - Internal data viz reporting and alerting app
- Typescript SDK for ingestion and interface apps
- RESTful API

## Functionality
Company data is ingested, parsed, and indexed, so that it is searchable and able to be expose it through "interface" apps: MCP, AI chatbots, Voice, or any outlet the customer can builds through a supplied SDK, API, and flexible app architecture.

Data is governed by strict rules (default is no data exposed) and logic flows that can be graphically built and inspected.

Detailed data traces show exactly who got what information in what conversation, as well as showing exactly why that data was surfaced for that particular user. 

## Data Governance
The data needs to be governed by very strict rules about who can access what, internal data is not able to be accessed by customers, and customer data is not allowed to be accessed by unauthenticated, anonymous visitors.

The context data fed into the RAG needs to be expertly guided by business rules set up by the organization (since every org structure is different), and context space is limited.

Logic guides the RAG so the context the agent receives is limited and targeted to the query, and within governance rules.

To achieve that, there needs to be tooling and logic around how data is seen by the AI. The AI backend needs to be pluggable and vendor free. (Deskbook should be able to swap in any AI provider, without a loss of functionality)

## Data-flow Tracing / Auditing
Deskbook has a deeply robust set of tooling for the org admins to trace and audit why a particular set of data was sent to the model and agent, and see the flow of logic and data from start to finish. The data flows are threaded like a chat or forum, for ease of visual parsing, and each data response should have a detailed sidebar panel that shows which app, data rule, logic flow, or governance changed the response.

## UI

The core of Deskbook has a minimal user interface, as it is mostly a tool that just works silently and headlessly in the application which the user spends most of their time.

## Example Personas (use cases)
- Data admin: Sees all the apps and data flows
- Company Exec: Data viz dashboards to see where data is flowing.
- Data Analyst: trace why customer wasn't able to complete a purchase in traces view.
- Manager: @mentions deskbook in Slack to see what company PTO policies are.
- Customer Service Rep: in Salesforce, deskbook plugin surfaces all the customer details: exactly what the customer ordered, when, and what warranty options are available, based on their geographical location.
- Customer: asks public chatbot about his pending order with the company, then pivots to ask if the company has another product available. The ai agent can add context in to become a sales expert as well as provide order details.
