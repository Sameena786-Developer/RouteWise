import type { Env } from './types';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS trips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  origin_label TEXT NOT NULL,
  origin_lat REAL NOT NULL,
  origin_lng REAL NOT NULL,
  origin_formatted_address TEXT,
  origin_place_id TEXT,
  origin_state TEXT,
  origin_country_code TEXT,
  destination_count INTEGER NOT NULL,
  distance_meters REAL NOT NULL,
  duration_seconds REAL NOT NULL,
  fuel_liters REAL NOT NULL DEFAULT 0,
  cost_inr REAL NOT NULL DEFAULT 0,
  objective TEXT NOT NULL,
  vehicle TEXT NOT NULL,
  round_trip INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  idempotency_key TEXT,
  request_fingerprint TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS trip_stops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id INTEGER NOT NULL,
  sequence_no INTEGER NOT NULL,
  input_order INTEGER NOT NULL DEFAULT 1,
  label TEXT NOT NULL,
  formatted_address TEXT,
  place_id TEXT,
  state TEXT,
  country_code TEXT,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  distance_from_prev_meters REAL NOT NULL DEFAULT 0,
  duration_from_prev_seconds REAL NOT NULL DEFAULT 0,
  delivered INTEGER NOT NULL DEFAULT 0,
  delivered_at TEXT,
  FOREIGN KEY (trip_id) REFERENCES trips(id)
);
CREATE INDEX IF NOT EXISTS idx_trips_user ON trips(user_id);
CREATE INDEX IF NOT EXISTS idx_trip_stops_trip ON trip_stops(trip_id);
`;

let schemaReady = false;

const MIGRATIONS = [
  'ALTER TABLE trips ADD COLUMN round_trip INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE trips ADD COLUMN origin_formatted_address TEXT',
  'ALTER TABLE trips ADD COLUMN origin_place_id TEXT',
  'ALTER TABLE trips ADD COLUMN origin_state TEXT',
  'ALTER TABLE trips ADD COLUMN origin_country_code TEXT',
  'ALTER TABLE trips ADD COLUMN request_fingerprint TEXT',
  'ALTER TABLE trip_stops ADD COLUMN input_order INTEGER NOT NULL DEFAULT 1',
  'ALTER TABLE trip_stops ADD COLUMN formatted_address TEXT',
  'ALTER TABLE trip_stops ADD COLUMN place_id TEXT',
  'ALTER TABLE trip_stops ADD COLUMN state TEXT',
  'ALTER TABLE trip_stops ADD COLUMN country_code TEXT',
];

export async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  const statements = SCHEMA.split(';').map((s) => s.trim()).filter((s) => s.length > 0);
  for (const stmt of statements) {
    await db.prepare(stmt + ';').run();
  }
  for (const m of MIGRATIONS) {
    try { await db.prepare(m + ';').run(); } catch { /* column may already exist */ }
  }
  schemaReady = true;
}

export function getDb(env: Env): D1Database {
  return env.DB;
}