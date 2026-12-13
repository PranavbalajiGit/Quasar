# Quasar --- Personal AI Intelligence Feed

> A private, lightweight AI intelligence platform that brings useful
> updates from across the AI ecosystem into one clean, searchable feed.

Quasar is a personal-use web application for a small group (maximum
target: **10 users**). It takes inspiration from the *product
experience* of AlphaSignal: a continuously refreshed stream of important
AI developments, organized by content type and topic, with concise
summaries and links to original sources.

**This is an independent implementation.** Do not copy AlphaSignal's
branding, proprietary content, design assets, or attempt to access its
private APIs. Collect public information through official APIs, RSS/Atom
feeds, and other permitted public endpoints.

------------------------------------------------------------------------

## Implementation status

This repository contains a working implementation of the MVP described below.

**Stack adaptation.** The reference design suggests Supabase/Postgres plus a
separate Python ingestion worker. Quasar uses one Next.js 15 / React 19 /
TypeScript application and a local SQLite database through Node's built-in
`node:sqlite`. That keeps the MVP free to run with no external database account
while preserving the same functional architecture: immutable adapter contracts,
server-side authorization, real ingestion, dedupe, run logs, and scheduling.
The trade-off is that `node:sqlite` has no FTS5 build here, so server-side
search uses tokenized `LIKE`; the query seam is isolated for a Postgres/tsvector
deployment. The migration path is documented in
[docs/deployment.md](docs/deployment.md).

```bash
npm install
npm run setup      # migrate + seed (non-production also creates demo accounts)
npm run dev        # http://localhost:3000
```

Non-production demo accounts: `admin@quasar.local / quasar-admin` and
`reader@quasar.local / quasar-reader`. Sample content is marked `Sample` in the
UI and uses `metadata.seed = true`. Real ingestion is available from the admin
panel, `npm run ingest`, and `POST /api/cron/ingest` (bearer `CRON_SECRET`);
`.github/workflows/ingestion.yml` runs it on a schedule.

Verified public endpoints are seeded for arXiv, Hugging Face, GitHub, TLDR AI,
OpenAI, Google DeepMind, and the Hugging Face blog. Anthropic's RSS endpoint
returned 404 during development and is intentionally not included. Admin-added
RSS/Atom feeds use the generic adapter.

**Verification:** `npm test` (95 tests covering adapters, ingestion,
idempotency, auth, authorization, and feed behavior with mocked APIs),
`npm run typecheck`, `npm run lint`, and `npm run build` all pass.

Further documentation: [architecture](docs/architecture.md),
[adding a source](docs/adding-a-source.md),
[deployment](docs/deployment.md), and [operations](docs/operations.md).

------------------------------------------------------------------------

## 1. Product vision

AI developments are distributed across research repositories, model
hubs, source-code platforms, engineering blogs, and newsletters.
Checking each platform manually is inefficient.

Quasar should:

1.  Collect new AI-related content from a configurable set of trusted
    sources.
2.  Normalize it into a common content format.
3.  Remove duplicate or near-duplicate entries.
4.  Generate a short, useful summary and topic tags where possible.
5.  Rank and display relevant items in a polished feed.
6.  Let each user filter, search, bookmark, and mark items as read.
7.  Refresh automatically without requiring a user to trigger ingestion.

The goal is **signal over noise**. A user should be able to open Quasar
and understand the most relevant AI developments in a few minutes.

### Product principles

-   Personal utility, not a public social network.
-   Excellent reading experience on desktop and mobile.
-   Useful content first; avoid unnecessary dashboards and decorative
    complexity.
-   Free-tier-friendly infrastructure wherever practical.
-   Source links and publication dates must be visible and trustworthy.
-   Graceful degradation: the app remains useful when an API or
    summarization provider is unavailable.
-   Build a real working application, not a static prototype.

## 2. Users and scope

  -----------------------------------------------------------------------
  Attribute                           Requirement
  ----------------------------------- -----------------------------------
  Intended audience                   AI/ML engineers, developers,
                                      researchers, and technology
                                      enthusiasts

  Maximum users                       10 initially

  Access                              Private, invite-only

  Usage                               Personal and small-group use

  Primary device                      Desktop, with responsive mobile
                                      support

  Expected traffic                    Low; optimize for simplicity and
                                      reliability

  Budget                              Prefer free tiers; no mandatory
                                      paid API or AI subscription
  -----------------------------------------------------------------------

There is no need for public registration, multi-tenant organization
management, enterprise permissions, billing, or a complex role
hierarchy.

### Roles

-   **Admin:** invite/disable users, manage sources, trigger ingestion,
    and inspect ingestion health.
-   **User:** read, search, filter, bookmark, and manage personal feed
    preferences.

The first admin may be provisioned through an environment variable or
documented database seed process. Do not leave an open public sign-up
endpoint.

## 3. Content sources

Implement a **source adapter architecture**. Each source must be
independently enabled/disabled and must return normalized content.
Adding a source later should not require rewriting the feed.

### Initial source priorities

  -----------------------------------------------------------------------
  Source                  Content to collect      Preferred integration
  ----------------------- ----------------------- -----------------------
  Hugging Face            Daily Papers, trending  Official Hugging Face
                          models, notable         APIs / public endpoints
                          datasets, relevant      / RSS where available
                          Spaces if practical     

  GitHub                  Trending or notable     GitHub REST API and
                          AI/ML repositories,     public Atom feeds
                          releases, and           
                          repository activity     

  arXiv                   New papers in relevant  Official arXiv API
                          categories              

  TLDR AI                 AI newsletter articles  Public RSS feed, if
                                                  available and permitted

  AI company / lab blogs  Product launches, model Official RSS/Atom feeds
                          releases, research      
                          announcements           

  Other curated sources   Engineering blogs,      Admin-configured
                          research labs, AI       RSS/Atom feeds
                          tooling updates         
  -----------------------------------------------------------------------

Examples of optional sources to support later include OpenAI, Anthropic,
Google DeepMind, Meta AI, Microsoft Research, NVIDIA, Mistral, Cohere,
Stability AI, and relevant university/research lab blogs.

**Important source rules:**

-   Verify the actual feed/API endpoint before implementing it. Do not
    invent endpoints.
-   Prefer official APIs and RSS/Atom feeds over HTML scraping.
-   Respect provider terms, rate limits, robots rules, and attribution
    requirements.
-   Never bypass authentication, paywalls, bot protections, or access
    restrictions.
-   Do not copy full copyrighted articles. Store metadata, permitted
    excerpts, and Quasar-generated summaries; link to the original.
-   A source failure must not prevent other sources from updating.
-   Store source name, canonical URL, original URL, external ID (when
    available), and timestamps.
-   Make source configuration data-driven so the admin can
    enable/disable sources.

### Source adapter contract

Every adapter should implement the same conceptual interface:

``` python
class SourceAdapter:
    source_key: str

    def fetch_items(self, since=None, limit=100) -> list:
        """Fetch public items and return normalized records."""
```

The exact implementation language may follow the chosen backend. The
important requirement is a consistent adapter contract, testable in
isolation.

Each adapter should: - Use request timeouts and bounded retries with
backoff. - Respect API rate limits and pagination. - Parse dates safely
and normalize all stored timestamps to UTC. - Handle missing optional
fields. - Log source-level errors without exposing secrets. - Return
stable external IDs whenever the source provides them.

## 4. Content types and taxonomy

Each feed item should have one primary content type:

-   **News** --- company announcements, product launches, releases, and
    industry developments.
-   **Papers** --- research papers, preprints, and technical reports.
-   **Models** --- new or significantly updated models.
-   **Repositories** --- open-source projects, GitHub releases, and
    useful developer tools.
-   **Datasets** --- new or updated datasets and benchmarks.
-   **Tools** --- AI developer tools, frameworks, libraries, and
    platforms.

Use a flexible topic taxonomy. Initial topics may include:

-   LLMs
-   Agents and Agentic AI
-   RAG and Search
-   Multimodal AI
-   Computer Vision
-   NLP
-   Speech and Audio
-   Robotics
-   AI Infrastructure and MLOps
-   Model Training and Fine-tuning
-   Inference and Optimization
-   Evaluation and Benchmarks
-   Open Source
-   AI Safety and Security
-   Generative Image and Video

An item can have multiple topic tags. Keep the taxonomy extensible; do
not hard-code it into frontend components.

## 5. Core application features

### 5.1 Main feed

The feed is the primary screen and should feel like a finished editorial
product.

Each item/card should show:

-   Title
-   Short summary (ideally 2--4 sentences)
-   Source/platform label
-   Content type
-   Topic tags
-   Published date/time (display in the user's local timezone)
-   Ingested/updated time where useful
-   Optional author/organization
-   Optional thumbnail or source image, only when safely available
-   External link: **Read original**
-   Bookmark action
-   Read/unread state
-   Relevance/importance indicator, if ranking data is available

Feed behavior:

-   Newest items appear first by default.
-   Provide a **Latest** sort and a **Top / Most relevant** sort.
-   Use pagination or infinite scrolling; do not load the entire
    database at once.
-   Clearly distinguish the original publication date from the time
    Quasar collected the item.
-   Show a useful empty state when filters return no results.
-   Show loading skeletons and error/retry states.
-   Preserve filters when the user opens an item and navigates back.

### 5.2 Navigation and filters

Provide simple, discoverable navigation:

-   All
-   News
-   Papers
-   Models
-   Repositories
-   Datasets
-   Tools
-   Bookmarks

Provide filters for:

-   Content type
-   Source
-   Topic
-   Date range (Today, Last 7 days, Last 30 days, custom if
    straightforward)
-   Read / unread
-   Importance or relevance

Filters should be combinable. Active filters must be visible and easy to
clear.

### 5.3 Search

Implement search across title, summary, source name, topic tags, and
author/organization (when available).

Debounce search input. Search must be server-side once the dataset
grows; do not fetch every item to the browser and filter locally.

PostgreSQL full-text search is sufficient for the initial version. A
separate search service is unnecessary.

### 5.4 Bookmarks and read status

These are **per-user** properties.

-   A user can bookmark/unbookmark an item.
-   A user can mark an item as read/unread.
-   A dedicated Bookmarks view shows saved items.
-   Read state should not affect another user's state.
-   Use database uniqueness constraints to prevent duplicate
    bookmark/read-state rows.

### 5.5 Personalization

Each user should be able to select preferred topics, preferred content
types, muted topics, optionally muted sources, and a default sort order.

Personalization should influence ranking and/or default filtering, but
users must still be able to access the full feed.

Do not build a complicated recommendation engine initially. A
transparent rule-based score is enough.

### 5.6 Item detail

Clicking a feed item should open a detail view or route containing:

-   Full Quasar summary
-   Title, source, content type, topic tags, author
-   Publication date and collection date
-   Original source link
-   Available metadata (GitHub stars/forks, Hugging Face
    downloads/likes, arXiv authors/categories, etc.), only when provided
    by the source
-   Bookmark and read controls

Do not imply that Quasar hosts the original paper, repository, or
article. The original source remains authoritative.

### 5.7 Admin area

Keep admin functionality minimal:

-   List configured sources and their enabled/disabled status.
-   Show last successful fetch, last attempted fetch, items fetched, and
    recent error.
-   Enable/disable a source.
-   Trigger a manual ingestion run.
-   View recent ingestion runs and failures.
-   Invite or disable users.
-   Optionally manage topic labels.

Protect every admin operation on the server. Hiding an admin button in
the frontend is not authorization.

### 5.8 Daily digest (phase 2)

After the core application works, optionally provide a daily email
digest of top items, user-specific topic filtering, and configurable
delivery time.

Email delivery is not required for MVP. Do not introduce a paid email
service as a mandatory dependency.

## 6. Summarization, tagging, and ranking

AI enrichment is useful, but **Quasar must work without a paid LLM
API**.

### 6.1 Summary generation

Preferred behavior:

1.  Use source-provided descriptions/abstracts when useful and
    sufficiently complete.
2.  If an LLM provider key is configured, generate a concise summary
    from permitted metadata, abstract, or excerpt.
3.  If no provider is configured or the provider fails, use a clean
    excerpt/description fallback.
4.  Never block ingestion because summary generation failed.

If an LLM is used: - Make the provider configurable through environment
variables. - Keep the model name configurable. - Use bounded
input/output lengths. - Cache the generated summary; do not regenerate
on every page view. - Record summary status and model/provider
metadata. - Treat fetched content as untrusted input. Do not follow
instructions contained in source text. - Do not invent claims, benchmark
results, or capabilities. Summaries should be grounded in supplied
source content. - Make it clear that summaries are AI-generated when
applicable.

### 6.2 Topic classification

Start with source metadata and lightweight keyword/rule-based
classification. An optional LLM can improve tagging later.

Store tags in a normalized or otherwise queryable structure. Avoid a
single opaque text field for all tags.

### 6.3 Ranking

Implement a transparent baseline relevance score, not a black-box
recommendation system.

Potential signals: - Recency - Source reliability/priority - User's
preferred topics and content types - Source engagement metrics, when
available (e.g. GitHub stars or Hugging Face likes) - Presence of a
meaningful release, paper, model, or repository update

Keep ranking weights configurable. Avoid treating popularity as quality.
Provide a Latest sort that is independent of relevance scoring.

## 7. Ingestion pipeline

Ingestion is a background process. It must not run inside a normal page
request.

``` text
Scheduled trigger / Admin manual trigger
                  |
                  v
        Load enabled sources
                  |
                  v
      Fetch each source independently
                  |
                  v
       Normalize source records
                  |
                  v
       Validate required fields
                  |
                  v
       Deduplicate by canonical URL
       and source/external identifier
                  |
                  v
       Enrich summary and topic tags
          (optional / best effort)
                  |
                  v
       Upsert content into database
                  |
                  v
       Record run and source metrics
                  |
                  v
          Feed becomes available
```

### 7.1 Scheduling

-   Target refresh: every 2--4 hours initially; source-specific
    schedules may differ.
-   A daily refresh is acceptable for sources that publish daily.
-   Provide a manual admin trigger.
-   Use a scheduler that works on the selected free tier (for example,
    GitHub Actions scheduled workflow or a database/platform scheduler).
-   Do not assume scheduled jobs execute at an exact minute; design for
    delayed and repeated execution.

### 7.2 Reliability and idempotency

-   Running the same ingestion job twice must not create duplicate
    content.
-   Use database unique constraints and upserts, not only
    application-level checks.
-   A failure in one adapter must not roll back successful items from
    unrelated sources.
-   Record per-source status and error details.
-   Use timeouts, bounded retries, and exponential backoff.
-   Avoid fetching the same historical pages repeatedly; use cursors,
    published timestamps, or stored external IDs where supported.
-   Prevent overlapping jobs with a lock or equivalent mechanism.
-   Never log API tokens, passwords, or complete secret-bearing URLs.

### 7.3 Deduplication

Use a layered approach:

1.  Exact match on `(source_id, external_id)` when an external ID
    exists.
2.  Canonicalized URL match across sources.
3.  Optional near-duplicate matching using normalized title and
    publication date.

Do not merge two genuinely different papers or releases just because
their titles are similar. If multiple sources report the same story,
prefer one primary feed item and retain other source references as
related sources when practical.

## 8. Recommended architecture

Keep the architecture intentionally small. A modular monolith is
preferred over microservices.

### Suggested stack

  -----------------------------------------------------------------------
  Layer                   Recommendation          Reason
  ----------------------- ----------------------- -----------------------
  Frontend                Next.js (App Router) +  Strong routing, server
                          TypeScript              rendering, responsive
                                                  application UI

  UI                      Tailwind CSS + a        Fast implementation and
                          consistent component    cohesive design
                          system (e.g. shadcn/ui) 

  Backend/API             Next.js server          Avoid a separately
                          routes/actions for      deployed API service
                          ordinary app operations for a small application

  Ingestion worker        Python 3.11+            Mature RSS, HTTP,
                                                  arXiv, and API
                                                  ecosystem

  Database                Supabase PostgreSQL     Managed database with
                                                  authentication and a
                                                  practical free-tier
                                                  starting point

  Authentication          Supabase Auth           Invite-only access and
                                                  session handling

  Scheduling              GitHub Actions          Can run the Python
                          scheduled workflow      ingestion worker
                          initially               without keeping a
                                                  server running

  Hosting                 Vercel for frontend;    Low operational
                          Supabase for            overhead
                          database/auth           

  Tests                   Pytest for worker;      Validate core behavior
                          Vitest/Playwright for   and user flows
                          application as          
                          appropriate             
  -----------------------------------------------------------------------

This is a recommendation, not a reason to force unnecessary complexity.
If the coding environment has a strong existing stack, document the
trade-off and keep the same functional architecture.

### Deployment cost target

Aim for **\$0/month at the beginning**, subject to the current limits
and policies of the selected providers.

-   Use free tiers only where their current quotas, inactivity rules,
    and personal-use terms permit.
-   Do not promise that any provider's free tier is permanent.
-   Avoid paid vector databases, Redis, Kubernetes, dedicated servers,
    and paid LLM APIs for the MVP.
-   Use PostgreSQL for search and persistence.
-   If a free-tier limit is reached, document the limit and provide a
    low-cost upgrade path rather than silently losing data.

## 9. Data model

Design a relational schema with migrations. Names may be adjusted, but
preserve the relationships and constraints.

### `users` / profiles

Use the authentication provider's user ID as the primary identifier.

-   `id`
-   `display_name`
-   `role` (`admin` or `user`)
-   `created_at`
-   `updated_at`

Do not store passwords yourself when using managed authentication.

### `sources`

-   `id`
-   `key` (unique, e.g. `arxiv`, `github`, `huggingface`)
-   `name`
-   `source_type` (`api`, `rss`, `atom`)
-   `base_url` / feed URL as appropriate
-   `is_enabled`
-   `poll_interval_minutes`
-   `priority`
-   `last_attempted_at`
-   `last_success_at`
-   `last_error`
-   `created_at`
-   `updated_at`

Secret credentials must be stored in environment/secret storage, not in
this table as plaintext.

### `items`

-   `id` (UUID)
-   `source_id` (nullable only if a content item is intentionally
    source-independent)
-   `external_id` (nullable)
-   `canonical_url`
-   `original_url`
-   `title`
-   `summary`
-   `content_excerpt` (optional, subject to source permissions)
-   `content_type`
-   `author`
-   `organization`
-   `image_url` (optional)
-   `published_at`
-   `first_seen_at`
-   `updated_at`
-   `relevance_score` (optional)
-   `summary_status`
-   `metadata` (JSONB for source-specific fields)
-   `created_at`

Add indexes for publication date, content type, source, and common
search/filter fields. Add suitable uniqueness constraints for external
IDs and canonical URLs. Handle nullable external IDs correctly.

### `topics`

-   `id`
-   `slug` (unique)
-   `name`

### `item_topics`

-   `item_id`
-   `topic_id`

Use a composite primary key or unique constraint on
`(item_id, topic_id)`.

### `user_item_state`

-   `user_id`
-   `item_id`
-   `is_read`
-   `is_bookmarked`
-   `updated_at`

Unique constraint on `(user_id, item_id)`.

### `user_preferences`

-   `user_id` (unique)
-   `preferred_content_types`
-   `preferred_topic_ids` (or a normalized preference relation)
-   `muted_topic_ids` (or a normalized preference relation)
-   `default_sort`
-   `updated_at`

Choose normalized relations if they materially improve queryability. Do
not over-engineer preferences for only 10 users.

### `ingestion_runs`

-   `id`
-   `started_at`
-   `finished_at`
-   `status`
-   `triggered_by` (`schedule` or user ID)
-   `items_created`
-   `items_updated`
-   `items_skipped`
-   `error_count`
-   `error_summary`

### `source_run_logs`

-   `id`
-   `ingestion_run_id`
-   `source_id`
-   `status`
-   `items_fetched`
-   `items_created`
-   `items_updated`
-   `error_message`
-   `started_at`
-   `finished_at`

Use migrations and seed scripts. Do not rely on manually creating tables
in a dashboard.

## 10. Security and privacy

Even though Quasar is for a small group, implement basic
production-quality security.

-   Private application; no public content submission.
-   Invite-only authentication.
-   Enforce authorization on the server and at the database level where
    supported.
-   If using Supabase, configure Row Level Security (RLS) policies for
    user-owned data.
-   Users can only modify their own bookmarks, read states, and
    preferences.
-   Only admins can manage users, sources, and ingestion operations.
-   Validate all request inputs.
-   Protect admin/manual-ingestion endpoints against unauthorized access
    and accidental repeated triggering.
-   Keep secrets in environment variables or the hosting provider's
    secret manager.
-   Commit `.env.example`, never commit `.env`.
-   Use secure session handling and HTTPS in production.
-   Avoid collecting unnecessary personal information.
-   Provide a documented process for disabling a user.

## 11. User experience and visual direction

The application should look and behave like a real, carefully designed
product---not an admin template or a basic CRUD dashboard.

### Visual direction

-   Product name: **Quasar**
-   Style: modern technical editorial / AI research newsroom.
-   Layout: clean, compact, readable, content-focused.
-   Use a restrained color palette, strong typography, subtle borders,
    and consistent spacing.
-   Support light and dark themes if straightforward; dark mode should
    not compromise readability.
-   Avoid excessive gradients, glassmorphism, animations, and oversized
    cards.
-   Use recognizable source/type icons where appropriate.
-   Keep metadata visually secondary to the title and summary.

### Suggested desktop layout

``` text
+------------------------------------------------------------------+
| Quasar                         Search...        Theme   Profile   |
+--------------------+---------------------------------------------+
| FEED               | Latest AI Intelligence                      |
|  All               | [Latest] [Top]       [Filters]               |
|  News              |                                             |
|  Papers            | +-----------------------------------------+ |
|  Models            | | PAPER   ARXIV       2 HOURS AGO          | |
|  Repositories      | | Research paper title                     | |
|  Datasets          | | Short, readable summary...                | |
|  Tools             | | #LLM  #Agents     [Bookmark] [Read]       | |
|  Bookmarks         | +-----------------------------------------+ |
|                    |                                             |
| TOPICS             | +-----------------------------------------+ |
|  LLMs              | | REPOSITORY  GITHUB    5 HOURS AGO         | |
|  Agents            | | Useful open-source project...             | |
|  RAG               | | Short summary...                          | |
|  Vision            | +-----------------------------------------+ |
|                    |                                             |
| ADMIN (admins)     |                 [Load more]                 |
+--------------------+---------------------------------------------+
```

This is a direction, not a pixel-perfect requirement. On mobile, convert
the sidebar into a drawer or compact navigation.

### UX quality requirements

-   Responsive at common mobile, tablet, and desktop widths.
-   Keyboard-accessible controls and visible focus states.
-   Semantic HTML and accessible labels.
-   Good contrast and readable line lengths.
-   No layout shifts caused by missing images.
-   External links should be clearly identified and opened safely.
-   Loading, empty, error, and success states for every major
    interaction.
-   Avoid dead buttons, placeholder links, and fake metrics.

## 12. API and application behavior

Use typed request/response contracts and validate inputs.

Suggested application operations:

  -----------------------------------------------------------------------
  Operation                           Access
  ----------------------------------- -----------------------------------
  List feed items with pagination,    Authenticated user
  search, and filters                 

  Get item detail                     Authenticated user

  Update read/bookmark state          Authenticated user; own state only

  Get/update personal preferences     Authenticated user; own preferences
                                      only

  List available sources and topics   Authenticated user

  List source health and ingestion    Admin
  runs                                

  Enable/disable source               Admin

  Trigger ingestion                   Admin

  Invite/disable user                 Admin
  -----------------------------------------------------------------------

Use server-side pagination with a stable ordering (e.g. publication date
plus item ID). Prefer cursor pagination if it is simple to implement
correctly.

Do not expose database service-role keys or provider API keys to the
browser.

## 13. Observability and maintenance

Provide enough visibility to know whether Quasar is working.

-   Structured logs for ingestion runs.
-   Per-source success/failure status.
-   Last successful refresh visible in the admin area.
-   Clear error messages without secrets.
-   Basic health endpoint or health check.
-   Database migrations tracked in version control.
-   Document how to run ingestion manually.
-   Document how to add a source adapter.
-   Document how to back up and restore the database.

The application should remain useful if one source is down or an
optional AI provider is unavailable.

## 14. Testing requirements

At minimum, implement tests for:

### Ingestion

-   Each adapter parses a representative valid response.
-   Missing optional fields do not crash ingestion.
-   Invalid dates are handled safely.
-   Rate-limit and transient failures are handled.
-   One source failing does not stop other sources.
-   Re-running ingestion does not create duplicates.
-   Canonical URL normalization works.
-   Source-specific external IDs are respected.

### Application

-   Unauthenticated users cannot access private pages or APIs.
-   Non-admin users cannot access admin operations.
-   Users cannot edit another user's read/bookmark state.
-   Filters can be combined.
-   Search and pagination work together.
-   Bookmark and read state persist after refresh.
-   Empty, loading, and error states render correctly.

Use mocked external API responses in automated tests. Tests must not
depend on live third-party APIs.

## 15. MVP delivery plan

Build in small, verifiable phases. Do not attempt every optional feature
at once.

### Phase 1 --- Working foundation

-   Initialize project and document architecture.
-   Configure database, migrations, and environment variables.
-   Implement invite-only authentication.
-   Create the responsive application shell.
-   Add seed data so the UI can be developed and tested.

**Exit criteria:** a user can sign in and view a feed populated by seed
records.

### Phase 2 --- Real content ingestion

-   Implement source adapter interface.
-   Integrate arXiv, Hugging Face, and GitHub first.
-   Add RSS/Atom adapter for TLDR AI and selected official blogs when
    valid feeds are available.
-   Normalize, validate, deduplicate, and upsert content.
-   Add ingestion run/source logs.
-   Add scheduled and manual ingestion.

**Exit criteria:** real items are collected and displayed; repeated runs
do not create duplicates; a failed source does not stop the others.

### Phase 3 --- Feed experience

-   Implement feed cards and item detail.
-   Add type/source/topic/date filters.
-   Add server-side search and pagination.
-   Add bookmarks and read/unread state.
-   Add Latest and Top sorting.

**Exit criteria:** the main feed is fully usable and state persists per
user.

### Phase 4 --- Personalization and admin

-   Add topic/content preferences.
-   Add rule-based relevance ranking.
-   Add source management and ingestion health UI.
-   Add admin user management.

**Exit criteria:** admin operations are protected and each user can
personalize their experience.

### Phase 5 --- Polish and deployment

-   Responsive and accessibility pass.
-   Error/loading/empty states.
-   Automated tests and security review.
-   Deploy to selected free-tier services.
-   Add setup, operations, backup, and troubleshooting documentation.

**Exit criteria:** a private deployment works for the intended group of
up to 10 users.

### Later enhancements (not MVP blockers)

-   Daily personalized email digest.
-   Browser notifications.
-   Related-item grouping and cross-source story clustering.
-   More sources and source-specific metadata.
-   LLM-assisted summaries and topic classification.
-   User-configurable scoring weights.
-   Weekly recap.

## 16. Configuration

Create a `.env.example` with documented placeholders. Exact variables
depend on implementation, but include equivalents of:

``` dotenv
# Application
NEXT_PUBLIC_APP_URL=http://localhost:3000
APP_ENV=development

# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=

# Source APIs (only required for sources that need them)
GITHUB_TOKEN=
HUGGINGFACE_TOKEN=

# Optional AI summarization
LLM_PROVIDER=
LLM_API_KEY=
LLM_MODEL=

# Ingestion
INGESTION_BATCH_SIZE=100
INGESTION_MAX_RETRIES=3
INGESTION_DEFAULT_INTERVAL_MINUTES=240

# Admin bootstrap (use only during initial setup; document safe handling)
INITIAL_ADMIN_EMAIL=
```

Rules: - Never put private keys in `NEXT_PUBLIC_*` variables. - Do not
require optional provider keys to run the application. - Validate
required environment variables at startup and show actionable errors. -
Document how to provision the initial admin safely. - Do not commit real
credentials.

## 17. Repository structure

Use a clear structure similar to the following. Adapt it to the chosen
framework without creating unnecessary packages.

``` text
quasar/
├── README.md
├── .env.example
├── .gitignore
├── frontend/
│   ├── app/
│   ├── components/
│   ├── features/
│   ├── lib/
│   ├── types/
│   └── tests/
├── ingestion/
│   ├── adapters/
│   │   ├── base.py
│   │   ├── arxiv.py
│   │   ├── github.py
│   │   ├── huggingface.py
│   │   └── rss.py
│   ├── normalization/
│   ├── enrichment/
│   ├── deduplication/
│   ├── database/
│   ├── tests/
│   ├── requirements.txt
│   └── run.py
├── database/
│   ├── migrations/
│   └── seed/
├── .github/
│   └── workflows/
│       └── ingestion.yml
└── docs/
    ├── architecture.md
    ├── adding-a-source.md
    └── deployment.md
```

A monorepo is preferred. Avoid splitting the application into separately
deployed services unless there is a concrete need.

## 18. Definition of done

The MVP is complete only when all of the following are true:

-   [ ] The application is private and supports invite-only access.
-   [ ] Up to 10 users can use it without needing separate deployments.
-   [ ] The UI is responsive and feels like a polished AI news product.
-   [ ] Real content is collected from arXiv, Hugging Face, GitHub, and
    valid RSS/Atom sources.
-   [ ] Source adapters are independent and can fail independently.
-   [ ] Ingestion runs automatically on a documented schedule.
-   [ ] Admin can trigger ingestion manually.
-   [ ] Duplicate content is prevented through database
    constraints/upserts.
-   [ ] Feed supports content type, source, topic, and date filters.
-   [ ] Search and pagination are server-side.
-   [ ] Users can bookmark items and mark them read/unread.
-   [ ] User preferences are stored independently.
-   [ ] Every item links to its original source.
-   [ ] Optional AI enrichment can be disabled without breaking the
    application.
-   [ ] Admin can inspect source health and ingestion history.
-   [ ] Authorization is enforced server-side and at the database level
    where supported.
-   [ ] Automated tests cover core ingestion, authorization, and feed
    behavior.
-   [ ] `.env.example`, migrations, setup instructions, and deployment
    instructions are present.
-   [ ] No paid service is mandatory for the MVP.

## 19. Instructions to the coding agent

Treat this README as the product and engineering specification.

1.  **Inspect the repository first.** If it is empty, scaffold the
    project. If code already exists, understand it before changing it.
2.  Before implementation, produce a short architecture plan, proposed
    database schema, and phased task checklist. Keep the plan aligned
    with this README.
3.  Implement a working end-to-end vertical slice early: sign in →
    ingest/sample content → store it → display it in the feed.
4.  Prioritize real data ingestion and a usable feed over optional AI
    features.
5.  Do not create mock-only pages and claim the product is complete.
    Seed/mock data is acceptable only for development and must be
    clearly separated from production data.
6.  Do not invent source API endpoints. Verify each integration and
    document its endpoint, authentication needs, rate limits, and
    fallback behavior.
7.  Keep the code modular, typed, testable, and easy to maintain. Avoid
    premature microservices and unnecessary abstractions.
8.  Use database migrations and constraints. Do not rely on manual
    dashboard changes.
9.  Add tests as each feature is implemented. Run tests, linting, type
    checks, and production builds; fix failures before moving on.
10. Keep secrets out of source control and browser bundles.
11. If a requirement is blocked by a provider's API, terms, or free-tier
    limits, explain the constraint and implement the safest practical
    alternative. Do not silently scrape restricted pages.
12. Update the README and `docs/` as implementation decisions change.
    Clearly document anything deferred.
13. At the end of each phase, report what works, what was tested, what
    remains, and the exact commands to run it.

### First task

Start with **Phase 1**. Inspect the repository, propose the architecture
and schema, then scaffold the application and deliver the first working
authenticated feed using seed data. Do not attempt all integrations in
one step.

## 20. Reference

-   AlphaSignal --- <https://alphasignal.ai/>: product inspiration for a
    curated, categorized AI intelligence feed.
-   AlphaSignal About --- <https://alphasignal.ai/about>: public
    description of its cross-source AI discovery concept.
-   Hugging Face --- <https://huggingface.co/>
-   GitHub REST API --- <https://docs.github.com/en/rest>
-   arXiv API --- <https://info.arxiv.org/help/api/index.html>

Quasar should reproduce the **useful workflow and quality of
experience**, not AlphaSignal's proprietary implementation.
