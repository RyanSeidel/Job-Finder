import { sqliteTable, integer, real, text } from 'drizzle-orm/sqlite-core'

// Every status a job can be in.
export const STATUSES = [
  'saved',
  'applied',
  'interviewing',
  'offer',
  'rejected',
  'ghosted'
] as const

// The type "one of the six statuses above", e.g. 'applied'
export type Status = (typeof STATUSES)[number]

// The `applications` table: one row per job you're tracking.
// Left side = name used in TypeScript, string = column name in the database file.
export const applications = sqliteTable('applications', {
  // Unique number for each row, assigned automatically (1, 2, 3, …)
  id: integer('id').primaryKey({ autoIncrement: true }),

  // Required: every job needs a company and a role
  company: text('company').notNull(),
  role: text('role').notNull(),

  // Optional link to the job posting
  url: text('url'),

  // Where the job is in your pipeline; new jobs start as 'saved'
  status: text('status', { enum: STATUSES }).notNull().default('saved'),

  // When you applied, stored as text (SQLite has no date type), e.g. '2026-11-30'
  appliedAt: text('applied_at'),

  // Free-form notes: recruiter name, salary range, interview thoughts…
  notes: text('notes'),

  // When this row was created, filled in automatically with the current time
  createdAt: text('created_at')
    .notNull()
    .$defaultFn(() => new Date().toISOString())
})

// A row as read from the database (id and createdAt are always present)
export type Application = typeof applications.$inferSelect

// What you pass in to create a row (id, status and createdAt are optional)
export type NewApplication = typeof applications.$inferInsert

// Every kind of job email we recognize
export const CATEGORIES = [
  'confirmation', // "Thanks for applying"
  'rejection', // "Unfortunately…"
  'interview', // "Let's schedule a call"
  'offer', // "We're pleased to offer you…"
  'recruiter', // A recruiter reaching out first
  'other' // Job-related, but none of the above
] as const

export type Category = (typeof CATEGORIES)[number]

// The `emails` table: job-related Gmail messages (headers and preview only, not full bodies)
export const emails = sqliteTable('emails', {
  id: integer('id').primaryKey({ autoIncrement: true }),

  // Gmail's own ids. gmailId is unique so the same email is never saved twice.
  gmailId: text('gmail_id').notNull().unique(),
  threadId: text('thread_id').notNull(),

  // "from" is a reserved word in SQL, so the column is called from_addr
  from: text('from_addr').notNull(),
  subject: text('subject').notNull(),
  snippet: text('snippet').notNull(), // Gmail's ~200-character preview

  // When Gmail received it (ISO timestamp)
  receivedAt: text('received_at').notNull(),

  // What kind of email this is, e.g. 'rejection' or 'interview'. Empty (null) = not classified yet.
  classification: text('classification', { enum: CATEGORIES }),

  // Which company and job it's about, if known (the AI fills these in from Step 2 on)
  company: text('company'),
  role: text('role'),

  // How sure the classifier is, from 0 to 1. Keyword rules are treated as fairly sure (0.9).
  confidence: real('confidence'),

  // When this email was used to create or update a job card. Set even if you later delete
  // that card, so the app doesn't keep re-creating cards you removed.
  linkedAt: text('linked_at'),

  // The job this email belongs to
  applicationId: integer('application_id').references(() => applications.id, {
    onDelete: 'set null'
  })
})

export type Email = typeof emails.$inferSelect

// The `settings` table: simple key → value pairs, e.g. 'gmail.lastSyncAt' → '2026-11-30T15:00:00Z'
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull()
})
