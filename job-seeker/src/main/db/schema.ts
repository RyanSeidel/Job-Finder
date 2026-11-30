import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core'

// Every status a job can be in. 
export const STATUSES = ['saved', 'applied', 'interviewing', 'offer', 'rejected', 'ghosted'] as const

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