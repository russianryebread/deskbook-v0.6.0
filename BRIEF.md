# Deskbook 1.0

## Product Brief

Deskbook a multi-tenant data governance and visibility platform. Its purpose is to ingest, index, and make an organization's data easily available to authorized people who need it.

## Technical Architecture
- Laravel Rust (laravel.com/rust/docs)
- PostgreSQL
- RAG
- A robust two-way plugin architecture:
  - Built-in and custom "ingestion" apps that can connect to and ingest knowledge from any platform, knowledge base, website, or API
    - 1st-party apps: Slack, Confluence, Salesforce, Markdown, Website-spidering.
  - Built-in and custom "interface" apps that can expose data in the correct way, to the correct people
    - 1st-party apps: MCP through Claude/GPT, Chatbot, Salesforce App, Slack.

## Functionality
Ingested data is ingested, parsed, and indexed, so that it is searchable and able to be expose it through "interface" apps: that are MCP, AI chatbots, voice, or any outlet the customer builds through the built-in SDK, API, and App architecture. Data is governed by strict rules (default is internal-only) and logic flows that can be graphically built and inspected. Detailed data traces show exactly who got what information and why they were allowed to see it. 

## Data Governance
The data needs to be governed by very strict rules about who can access what, internal data is not able to be accessed by customers, and customer data is not allowed to be accessed by unauthenticated, anonymous visitors. The context data fed into the RAG needs to be expertly guided by business rules set up by the organization (since every org is different), and limited, so there is not too much context in the window. To achieve that, there needs to be tooling and logic around how data is seen by the AI. The AI backend needs to be pluggable and vendor free. (I should be able to swap in any AI provider, without loss of functionality)

## Data-flow Tracing / Auditing
Deskbook has a deeply robust set of tooling for the org admins to trace and audit why a particular set of data was sent to the agent, and see the flow of logic and data from start to finish. The data flows are threaded like a chat or forum, for ease of visual parsing, and each data response should have a detailed sidebar panel that shows which app, data rule, logic flow, or governance changed the response.

## UI
The core of Deskbook has a minimal user interface, as it is mostly a tool that just works silently and heedlessly in the application which the user spends most of their time.

## Example Personas
- Data admin: Sees all the apps and data flows
- Company Exec: Data viz dashboards to see where data is flowing, 
- Manager: Slack searches of
