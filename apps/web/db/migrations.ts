import type { DatabaseSync } from 'node:sqlite';
import { ambiguousArtistNames } from '../lib/domain/ambiguous-artist-names.ts';

type Migration = {
  version: number;
  name: string;
  run: (database: DatabaseSync) => void;
};

function columnNames(database: DatabaseSync, table: string): Set<string> {
  return new Set(
    (database.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>)
      .map((column) => column.name),
  );
}

function addColumns(
  database: DatabaseSync,
  table: string,
  columns: ReadonlyArray<readonly [string, string]>,
): void {
  const existing = columnNames(database, table);
  for (const [name, definition] of columns) {
    if (!existing.has(name)) database.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  }
}

const migrations: Migration[] = [
  {
    version: 1,
    name: 'event_media_columns',
    run(database) {
      addColumns(database, 'canonical_events', [
        ['image_url', 'TEXT'],
        ['image_width', 'INTEGER'],
        ['image_height', 'INTEGER'],
        ['image_attribution', 'TEXT'],
        ['image_source_url', 'TEXT'],
        ['image_fallback', 'INTEGER NOT NULL DEFAULT 0'],
      ]);
    },
  },
  {
    version: 2,
    name: 'media_rights_columns',
    run(database) {
      addColumns(database, 'artist_media', [
        ['creator', 'TEXT'],
        ['license_name', 'TEXT'],
        ['license_url', 'TEXT'],
        ['usage_policy', "TEXT NOT NULL DEFAULT 'linked_preview'"],
      ]);
    },
  },
  {
    version: 3,
    name: 'verified_event_link_columns',
    run(database) {
      addColumns(database, 'canonical_events', [
        ['best_link_url', 'TEXT'],
        ['best_link_role', 'TEXT'],
        ['best_link_source', 'TEXT'],
        ['best_link_score', 'INTEGER'],
        ['best_link_verified_at', 'INTEGER'],
        ['data_authority_score', 'INTEGER NOT NULL DEFAULT 40'],
        ['data_source_id', 'TEXT'],
        ['data_verified_at', 'INTEGER'],
      ]);
    },
  },
  {
    version: 4,
    name: 'v27_identity_and_media_repairs',
    run(database) {
      database.exec(`
        DELETE FROM artist_media WHERE is_fallback = 1;
        UPDATE canonical_events
        SET official_url = '/events/' || id
        WHERE provider = 'predicthq'
          AND official_url LIKE 'https://www.predicthq.com/events/%';
        INSERT OR IGNORE INTO market_discovery_state (market_code, updated_at) VALUES
          ('SG', 0), ('HK', 0), ('JP', 0), ('TW', 0), ('TH', 0), ('KR', 0),
          ('MY', 0), ('PH', 0), ('ID', 0), ('VN', 0), ('AU', 0), ('NZ', 0);
      `);
      const ambiguousNames = [...ambiguousArtistNames];
      database.prepare(`
        DELETE FROM artist_media
        WHERE provider = 'ticketmaster-discovery'
          AND normalized_name IN (${ambiguousNames.map(() => '?').join(', ')})
      `).run(...ambiguousNames);
      database.exec(`
        DELETE FROM artist_sources
        WHERE source_id = 'wikidata' AND external_id = 'Q27951671'
          AND artist_id IN (
            SELECT id FROM artist_catalog
            WHERE normalized_name = 'lucy' AND artist_type = 'group'
          );
        UPDATE artist_catalog
        SET source_count = (SELECT COUNT(*) FROM artist_sources WHERE artist_id = artist_catalog.id)
        WHERE normalized_name = 'lucy';
        DELETE FROM canonical_events
        WHERE id IN ('predicthq:YsfShULyDLBFpbhPsq', 'predicthq:wsFPHNbrcq9Bmie9rN');
      `);
    },
  },
  {
    version: 5,
    name: 'automation_control_plane_and_event_lifecycle',
    run(database) {
      addColumns(database, 'canonical_events', [
        ['lifecycle_status', "TEXT NOT NULL DEFAULT 'scheduled'"],
        ['status_changed_at', 'INTEGER'],
      ]);
      addColumns(database, 'event_source_links', [
        ['source_status', "TEXT NOT NULL DEFAULT 'scheduled'"],
      ]);
      database.exec(`
        CREATE TABLE IF NOT EXISTS scheduler_jobs (
          job_name TEXT PRIMARY KEY NOT NULL,
          lease_owner TEXT,
          lease_expires_at INTEGER,
          last_started_at INTEGER,
          last_finished_at INTEGER,
          last_status TEXT NOT NULL DEFAULT 'idle',
          last_error TEXT,
          last_result_json TEXT,
          consecutive_failures INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_scheduler_jobs_lease
          ON scheduler_jobs(lease_expires_at);

        CREATE TABLE IF NOT EXISTS provider_change_sync_state (
          provider TEXT PRIMARY KEY NOT NULL,
          cursor_at TEXT,
          window_end_at TEXT,
          resume_url TEXT,
          last_status TEXT NOT NULL DEFAULT 'idle',
          items_seen INTEGER NOT NULL DEFAULT 0,
          items_changed INTEGER NOT NULL DEFAULT 0,
          last_error TEXT,
          last_started_at INTEGER,
          last_finished_at INTEGER,
          updated_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_canonical_events_lifecycle_date
          ON canonical_events(lifecycle_status, starts_at);
      `);
    },
  },
  {
    version: 6,
    name: 'publication_quarantine_for_identity_safety',
    run(database) {
      database.exec(`
        CREATE TABLE IF NOT EXISTS event_publication_quarantine (
          event_id TEXT PRIMARY KEY NOT NULL,
          reason TEXT NOT NULL,
          evidence_json TEXT NOT NULL DEFAULT '{}',
          created_at INTEGER NOT NULL,
          released_at INTEGER,
          FOREIGN KEY (event_id) REFERENCES canonical_events(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_event_publication_quarantine_active
          ON event_publication_quarantine(released_at, created_at DESC);

        INSERT OR IGNORE INTO event_publication_quarantine
          (event_id, reason, evidence_json, created_at)
        SELECT id, 'artist_identity_mismatch',
          json_object('artist', artist, 'eventName', name, 'provider', provider),
          CAST(strftime('%s', 'now') AS INTEGER) * 1000
        FROM canonical_events
        WHERE (
          (lower(COALESCE(artist, '')) = 'belle' AND lower(name) LIKE 'belle and sebastian%')
          OR (lower(COALESCE(artist, '')) = 'shannon' AND lower(name) LIKE 'shannon noll%')
          OR (lower(COALESCE(artist, '')) = 'fia' AND lower(name) LIKE 'fia - the love me tour%')
          OR (lower(COALESCE(artist, '')) = 'nfl' AND lower(name) LIKE 'nfl%kickoff%')
        );

        DELETE FROM artist_provider_identities
        WHERE provider = 'ticketmaster-discovery' AND artist_id IN (
          SELECT id FROM artist_catalog
          WHERE lower(canonical_name) IN ('belle', 'shannon', 'fia', 'nfl')
        );
        DELETE FROM provider_artist_lookup_cache
        WHERE provider = 'ticketmaster-discovery'
          AND lower(normalized_name) IN ('belle', 'shannon', 'fia', 'nfl');
        UPDATE artist_identity_candidates
        SET status = 'needs_review',
          last_error = 'Existing name-only provider binding revoked by identity safety migration',
          next_check_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 + 15552000000
        WHERE provider = 'ticketmaster-discovery'
          AND lower(artist_name) IN ('belle', 'shannon', 'fia', 'nfl');

        UPDATE event_link_evidence
        SET validation_state = 'quarantined',
          failure_code = COALESCE(failure_code, 'historical_proof_missing'),
          next_check_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000,
          updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
        WHERE validation_state = 'verified'
          AND source_id <> 'ticketmaster-discovery'
          AND COALESCE(json_extract(evidence_json, '$.discoveredBy'), '') <> 'ticketmaster'
          AND (http_status IS NULL OR http_status < 200 OR http_status >= 300);

        UPDATE canonical_events AS event
        SET best_link_url = NULL, best_link_role = NULL, best_link_source = NULL,
          best_link_score = NULL, best_link_verified_at = NULL,
          updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
        WHERE EXISTS (
          SELECT 1 FROM event_link_evidence invalid
          WHERE invalid.event_id = event.id
            AND invalid.canonical_url = event.best_link_url
            AND invalid.validation_state <> 'verified'
        ) AND NOT EXISTS (
          SELECT 1 FROM event_link_evidence valid
          WHERE valid.event_id = event.id
            AND valid.canonical_url = event.best_link_url
            AND valid.validation_state = 'verified'
        );
      `);
    },
  },
];

export function runMigrations(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL UNIQUE,
      applied_at INTEGER NOT NULL
    );
  `);
  const applied = new Set(
    (database.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>)
      .map((row) => row.version),
  );
  const insert = database.prepare(
    'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
  );
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    database.exec('BEGIN IMMEDIATE');
    try {
      migration.run(database);
      insert.run(migration.version, migration.name, Date.now());
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }
}
