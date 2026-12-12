import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';
import { DATA_DIR, ensureStorageDirs } from './config.js';

const require = createRequire(import.meta.url);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS movies (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  release_year INTEGER,
  language TEXT NOT NULL DEFAULT 'Telugu',
  extra_info TEXT NOT NULL DEFAULT '',
  poster_path TEXT,
  video_path TEXT,
  video_size INTEGER,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_movies_status ON movies (status);
CREATE INDEX IF NOT EXISTS idx_movies_created ON movies (created_at DESC);
`;

let db = null;
let dbPath = null;

export async function initDb() {
  ensureStorageDirs();
  const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
  const SQL = await initSqlJs({ locateFile: () => wasmPath });

  dbPath = path.join(DATA_DIR, 'cinema.sqlite');
  db = fs.existsSync(dbPath)
    ? new SQL.Database(fs.readFileSync(dbPath))
    : new SQL.Database();

  db.exec(SCHEMA);
  persist();
  return db;
}

export function getDb() {
  if (!db) throw new Error('Database not initialised');
  return db;
}

/** Flush the in-memory database to disk atomically. */
export function persist() {
  if (!db || !dbPath) return;
  const bytes = Buffer.from(db.export());
  const tmp = `${dbPath}.tmp`;
  fs.writeFileSync(tmp, bytes);
  fs.renameSync(tmp, dbPath);
}

export function all(sql, params = []) {
  const stmt = getDb().prepare(sql);
  try {
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

export function get(sql, params = []) {
  const rows = all(sql, params);
  return rows.length ? rows[0] : null;
}

export function run(sql, params = []) {
  getDb().run(sql, params);
  persist();
}
