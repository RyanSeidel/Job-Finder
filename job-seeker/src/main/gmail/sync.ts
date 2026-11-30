import { google } from 'googleapis'
import { desc, inArray } from 'drizzle-orm'
import { db } from '../db'
import { emails, type Email } from '../db/schema'
import { getGmailClient } from './auth'

// Gmail search (same syntax as the Gmail search box): last 90 days, skip promotions/social,
// and only emails with typical job-application wording.
const QUERY = [
  'newer_than:90d',
  '-category:promotions',
  '-category:social',
  '("thank you for applying" OR "your application" OR "application received" OR "applied to"' +
    ' OR interview OR recruiter OR "next steps" OR "offer letter" OR "not moving forward"' +
    ' OR "other candidates")'
].join(' ')

const MAX_PER_SYNC = 200

// Gmail previews contain HTML codes like &#39; for an apostrophe
function decodeEntities(text: string): string {
  return text
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

// Fetch new matching emails from Gmail and save them. Returns how many were new.
export async function syncEmails(): Promise<number> {
  const auth = getGmailClient()
  if (!auth) throw new Error('Connect Gmail first.')
  const gmail = google.gmail({ version: 'v1', auth })

  // 1. Search: Gmail returns only message ids, 100 per page
  const ids: string[] = []
  let pageToken: string | undefined
  do {
    const res = await gmail.users.messages.list({
      userId: 'me',
      q: QUERY,
      maxResults: 100,
      pageToken
    })
    for (const m of res.data.messages ?? []) if (m.id) ids.push(m.id)
    pageToken = res.data.nextPageToken ?? undefined
  } while (pageToken && ids.length < MAX_PER_SYNC)
  if (ids.length === 0) return 0

  // 2. Skip emails already saved
  const known = new Set(
    db
      .select({ gmailId: emails.gmailId })
      .from(emails)
      .where(inArray(emails.gmailId, ids))
      .all()
      .map((r) => r.gmailId)
  )
  const fresh = ids.filter((id) => !known.has(id))

  // 3. Fetch From/Subject/preview for the new ones, 10 at a time, and save them
  for (let i = 0; i < fresh.length; i += 10) {
    const batch = fresh.slice(i, i + 10)
    const results = await Promise.all(
      batch.map((id) =>
        gmail.users.messages.get({
          userId: 'me',
          id,
          format: 'metadata', // headers + preview only, not the full body
          metadataHeaders: ['From', 'Subject']
        })
      )
    )

    for (const { data } of results) {
      if (!data.id) continue
      const header = (name: string): string =>
        data.payload?.headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ??
        ''

      db.insert(emails)
        .values({
          gmailId: data.id,
          threadId: data.threadId ?? '',
          from: header('From'),
          subject: header('Subject') || '(no subject)',
          snippet: decodeEntities(data.snippet ?? ''),
          receivedAt: new Date(Number(data.internalDate)).toISOString()
        })
        .onConflictDoNothing() // already saved: skip
        .run()
    }
  }

  return fresh.length
}

// Saved emails, newest first
export function listEmails(): Email[] {
  return db.select().from(emails).orderBy(desc(emails.receivedAt)).limit(500).all()
}
