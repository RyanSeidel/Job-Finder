import { app } from 'electron'
import { join } from 'path'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema'

// Where the database file lives on disk, e.g.
// C:\Users\<you>\AppData\Roaming\job-seeker\job-finder.db
const dbPath = join(app.getPath('userData'), 'job-finder.db')

// Open the file (SQLite creates it if it doesn't exist yet)
const sqlite = new Database(dbPath)

// WAL mode: faster writes and safer if the app crashes mid-save
sqlite.pragma('journal_mode = WAL')

// SQLite ignores links between tables (like emails → applications) unless this is on
sqlite.pragma('foreign_keys = ON')

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company TEXT NOT NULL,
    role TEXT NOT NULL,
    url TEXT,
    status TEXT NOT NULL DEFAULT 'saved',
    applied_at TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    gmail_id TEXT NOT NULL UNIQUE,
    thread_id TEXT NOT NULL,
    from_addr TEXT NOT NULL,
    subject TEXT NOT NULL,
    snippet TEXT NOT NULL,
    received_at TEXT NOT NULL,
    classification TEXT,
    application_id INTEGER REFERENCES applications(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`)

// Migrations: columns added after a table was first created.
// "CREATE TABLE IF NOT EXISTS" skips tables that already exist, so it never adds new
// columns to your existing database file. Instead, we look at which columns the table has
// and add any that are missing. Safe to run on every start: it only does something once.
function addColumnIfMissing(table: string, column: string, type: string): void {
  // PRAGMA table_info lists a table's columns, one row each, with the name in `name`
  const columns = sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  if (!columns.some((c) => c.name === column)) {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
  }
}

// Phase 3: what the classifier learned about each email
addColumnIfMissing('emails', 'company', 'TEXT')
addColumnIfMissing('emails', 'role', 'TEXT')
addColumnIfMissing('emails', 'confidence', 'REAL') // REAL = a decimal number, e.g. 0.9
addColumnIfMissing('emails', 'linked_at', 'TEXT')

// The Drizzle wrapper: the rest of the app uses `db` to read and write
export const db = drizzle(sqlite, { schema })
