import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '../db'
import {
  applications,
  emails,
  type Application,
  type Category,
  type Email,
  type Status
} from '../db/schema'
import { classifyByRules } from './rules'
import { extractCompanyAndRole, normalizeName } from './extract'

// Shown on cards created from an email that didn't say which job it was
const UNKNOWN_ROLE = '(role unknown)'

// Which board column each kind of email moves a job to.
// Recruiter outreach isn't an application, so it doesn't create cards.
const STATUS_FOR: Partial<Record<Category, Status>> = {
  confirmation: 'applied',
  interview: 'interviewing',
  offer: 'offer',
  rejection: 'rejected'
}

// How far along each status is. Jobs only ever move forward: an old "thanks for applying"
// email must not drag a job back from Interviewing to Applied.
const PROGRESS: Record<Status, number> = {
  saved: 0,
  ghosted: 0,
  applied: 1,
  interviewing: 2,
  rejected: 3,
  offer: 4
}

// 1. Label every email that has no category yet, using the keyword rules.
// Emails no rule matches stay unlabeled (null) for the AI in Step 2.
function classifyPending(): void {
  const pending = db.select().from(emails).where(isNull(emails.classification)).all()
  for (const email of pending) {
    const result = classifyByRules(email.subject, email.snippet)
    if (!result) continue
    db.update(emails)
      .set({ classification: result.category, confidence: result.confidence })
      .where(eq(emails.id, email.id))
      .run()
  }
}

// "Lockheedmartin" and "Lockheed Martin" are the same company; so are "Rise" and "Rise Broadband"
function sameCompany(a: string, b: string): boolean {
  const x = normalizeName(a)
  const y = normalizeName(b)
  if (x === y) return true
  return Math.min(x.length, y.length) >= 3 && (x.startsWith(y) || y.startsWith(x))
}

// Find the card this email is about, or undefined if there isn't one yet
function findApplication(company: string, role: string | null): Application | undefined {
  // Newest first, so a role-less email ("Keep track of your application") goes to the latest card
  const matches = db
    .select()
    .from(applications)
    .orderBy(desc(applications.id))
    .all()
    .filter((a) => sameCompany(a.company, company))

  if (!role) return matches[0]
  return (
    // Same company and the same job title…
    matches.find((a) => normalizeName(a.role) === normalizeName(role)) ??
    // …or a card for this company whose job title we didn't know yet
    matches.find((a) => a.role === UNKNOWN_ROLE)
  )
  // Same company but a different job title: a separate application, so a new card
}

// The email's date as YYYY-MM-DD in your time zone
function localDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA')
}

// 2. For each labeled email not handled yet: find or create its card, and move the card forward
function linkEmail(email: Email): boolean {
  const status = email.classification ? STATUS_FOR[email.classification] : undefined
  if (!status) return false

  const found = extractCompanyAndRole(email.from, email.subject, email.snippet)
  const company = email.company ?? found.company
  const role = email.role ?? found.role
  // No idea which company: leave it for the AI (Step 2) to figure out
  if (!company) return false

  let app = findApplication(company, role)

  if (!app) {
    // New card, straight into the right column
    app = db
      .insert(applications)
      .values({
        company,
        role: role ?? UNKNOWN_ROLE,
        status,
        appliedAt: status === 'applied' ? localDate(email.receivedAt) : null,
        notes: `Added automatically from an email: "${email.subject}"`
      })
      .returning()
      .get()
  } else {
    const changes: Partial<Application> = {}
    // Fill in the job title if the card didn't have one
    if (role && app.role === UNKNOWN_ROLE) changes.role = role
    // Move forward only, never back
    if (PROGRESS[status] > PROGRESS[app.status]) changes.status = status
    // Use the confirmation email's date as the date you applied
    if (status === 'applied' && !app.appliedAt) changes.appliedAt = localDate(email.receivedAt)
    if (Object.keys(changes).length > 0) {
      db.update(applications).set(changes).where(eq(applications.id, app.id)).run()
    }
  }

  // Remember what we learned, and that this email is done
  db.update(emails)
    .set({ company, role, applicationId: app.id, linkedAt: new Date().toISOString() })
    .where(eq(emails.id, email.id))
    .run()
  return true
}

// Label new emails, then turn them into job cards. Runs after every sync and at startup.
// Returns how many emails created or updated a card.
export function processPendingEmails(): number {
  classifyPending()

  // Oldest first, so the board ends up in the latest state:
  // "thanks for applying" (Applied) → later "let's schedule a call" (Interviewing)
  const pending = db
    .select()
    .from(emails)
    .where(
      and(
        isNull(emails.linkedAt),
        inArray(emails.classification, ['confirmation', 'interview', 'offer', 'rejection'])
      )
    )
    .orderBy(asc(emails.receivedAt))
    .all()

  let linked = 0
  for (const email of pending) if (linkEmail(email)) linked++
  return linked
}
