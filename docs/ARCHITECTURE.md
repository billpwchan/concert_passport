# Architecture

## System shape

Concert Passport is a modular monorepo with one shared domain language and two client experiences.

```text
MusicBrainz + Wikidata       ──► artist identity graph ──► adaptive refresh queue
official/licensed providers ──► source adapters      ──► canonical event catalog
official verified links     ──► automatic resolver   ──► outbound-link policy
market sweep worker         ──► ingestion audit      ──► measured market coverage
                                                      │
                                                      ▼
iOS app ◄────────── API routes / accounts / SQLite state ─────► Web app
   │                                                           │
Swift lifecycle core                                   responsive product UI
```

The central object is a `ConcertJourney`, not a generic event card. A journey owns a venue-local performance, prerequisites and ticket milestones, source evidence, user completion state, and eventual attendance.

## Web runtime

`apps/web` is a standard Next.js 16 TypeScript app running on Node.js 22.

- Server components render registry and journey data.
- Client components own countdowns, filters, and optimistic task interactions.
- Route handlers expose discovery, sources, registration, login, saved shows, follows, and plan mutations.
- Email/password accounts use salted scrypt hashes. Opaque browser session tokens are random, hashed at rest, rotated at authentication boundaries, and never exposed to client JavaScript.
- Anonymous browser state can be merged into an authenticated member account.
- SQLite uses WAL mode, an explicit persistent volume, and ordered transactional schema migrations. Account, session, catalog, library, plan, ingestion, lifecycle, and scheduler-control tables are bootstrapped idempotently at runtime.
- MapLibre GL JS renders the interactive Atlas using OpenFreeMap styles; the result list remains the accessible source of truth.
- The production web container exposes no host port and is reachable only through the existing Caddy gateway network. An isolated worker shares the image and data volume but has no HTTP ingress.

Scheduled work is protected by authenticated internal routes and database-backed leases. Identity, event, link, and media jobs have independent bounded cadences and failure isolation. The complete closed-loop architecture is documented in [AUTONOMOUS_DISCOVERY_ARCHITECTURE.md](AUTONOMOUS_DISCOVERY_ARCHITECTURE.md).

## Source boundary

The adapter interface returns normalized `DiscoveredEvent` values and independent health states. Ticketmaster, Live Nation official artist calendars, PredictHQ, and the exact-date verified official calendar run independently; one provider failure does not discard the others. Artist-only Ticketmaster searches use stable attraction IDs through a shared rate gate. Market sweeps combine a focused K-pop classification with bounded broad pages, while PredictHQ sweeps split the year into non-overlapping date windows instead of repeating the first 50 results. A separate resumable PredictHQ update feed consumes active and deleted records so cancellation and deletion are not inferred from search absence. Live Nation calendar pages contribute every structured APAC date on a matched artist page. The verified calendar accepts only exact dates and times from first-party artist, promoter, venue, or seller pages and never fills missing fields by inference. An unavailable adapter returns an empty result; it never substitutes sample data. Public search input is constrained, rate-limited, and cached for ten minutes. Consumer views translate connector state into neutral availability language and never expose credentials.

Discovery upserts provider records into `canonical_events`. Exact Ticketmaster event links are distinguished from PredictHQ data-only records; the latter open an internal event page with an explicit pending-link state. Saved plans reference the canonical record so refreshes can update an existing item instead of creating a second hardcoded copy.

The launch artist list is a bootstrap only. MusicBrainz and Wikidata continuously expand a persisted artist graph with external IDs and multilingual aliases. The refresh worker selects a bounded adaptive queue using follows, recent events, confidence, priority and next-due time. It also rotates through all twelve APAC markets so an artist missing from the identity graph can still enter from an event provider's explicit K-pop classification. See [SELF_EVOLVING_KPOP_CATALOG.md](SELF_EVOLVING_KPOP_CATALOG.md).

Each run writes per-connector outcomes, retains every provider relationship in `event_source_links`, and creates an `event_versions` snapshot when a material normalized field changes. Missing ticket pages enter the private metasearch and deterministic inspection pipeline. Accepted links require official-host and event-level evidence; conflicts are quarantined and retried automatically. This is neither a seller-page scraper nor a queue bot. The complete source contract lives in [SOURCE_INTEGRATION_SYSTEM.md](SOURCE_INTEGRATION_SYSTEM.md).

The source registry is a policy artifact, not permission to scrape. It records market, tier, capability, official host, and partnership status. Event-level authorization still takes precedence: a known platform can host both official and unrelated content.

## Time and lifecycle invariants

- Critical moments are stored as absolute instants plus an IANA venue time zone.
- Registration close and sale open are distinct milestone types.
- Lottery application, result, winner payment, delivery, doors, and show can each be separate.
- Alerts are calculated from the operative deadline and remain deterministic.
- A critical correction creates a material-change version. Provider lifecycle state is reconciled across all attached sources before public visibility changes.

## iOS

`apps/ios` is a native iOS 17 SwiftUI app with MapKit and Observation.

- `Core` contains Sendable Foundation models and pure lifecycle functions.
- `Services` contains the API boundary and main-actor application state.
- `Features` contains Today, Atlas, Plans/Journey, and Passport.
- The core is also exposed as a Swift package so lifecycle semantics can run in CI without an iOS simulator.

The current native client reads discovery and keeps sample plan interaction in memory. Production mobile mutations require a dedicated mobile account/session design; the browser cookie is not a mobile authentication protocol.

## Security and privacy boundary

The implementation does not store payment cards, seller credentials, barcodes, government ID, or ticket PDFs. Public memories and operational ticket material must remain separate data projections. All external purchase actions require an explicit user gesture to an HTTPS destination.

## Next architectural increments

1. Connector, cohort-lag, lifecycle, and data-quality dashboards with alert routing.
2. Immutable raw evidence hashes and per-field provenance beyond material-change snapshots.
3. Transactional notification outbox, APNs delivery audit, acknowledgement, and calendar redundancy.
4. PostgreSQL and a durable queue before horizontal application scaling.
5. Mobile authentication, durable offline plan state, verified email, recovery, export/deletion, and privacy-safe public Passport projections.
