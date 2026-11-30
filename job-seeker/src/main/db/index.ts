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
  )
`)

// The Drizzle wrapper: the rest of the app uses `db` to read and write
export const db = drizzle(sqlite, { schema })