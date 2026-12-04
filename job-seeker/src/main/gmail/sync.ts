import { BrowserWindow } from 'electron'
import { google } from 'googleapis'
import { desc, inArray } from 'drizzle-orm'
import { db } from '../db'
import { emails, type Email } from '../db/schema'
import { getSetting, setSetting } from '../db/settings'
import { processPendingEmails } from '../ai/process'
import { getGmailClient } from './auth'

const LAST_SYNC_KEY = 'gmail.lastSyncAt'
const MAX_PER_SYNC = 200

// Only emails with typical job-application wording, skipping Promotions and Social tabs
const JOB_FILTER = [
  '-category:promotions',
  '-category:social',
  '("thank you for applying" OR "your application" OR "application received" OR "applied to"' +
    ' OR interview OR recruiter OR "next steps" OR "offer letter" OR "not moving forward"' +
    ' OR "other candidates")'
].join(' ')

// First sync: the last 90 days. After that: only mail since the last sync
// (minus a day of overlap, in case Gmail was slow to index something; duplicates are skipped anyway).
function buildQuery(): string {
  const last = getSetting(LAST_SYNC_KEY)
  if (!last) return `newer_than:90d ${JOB_FILTER}`
  const afterSeconds = Math.floor(Date.parse(last) / 1000) - 24 * 60 * 60
  return `after:${afterSeconds} ${JOB_FILTER}`
}

// Gmail previews contain HTML codes like &#39; for an apostrophe
function decodeEntities(text: string): string {
  return text
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

async function doSync(): Promise<number> {
  const auth = getGmailClient()
  if (!auth) throw new Error('Connect Gmail first.')
  const gmail = google.gmail({ version: 'v1', auth })
  const startedAt = new Date().toISOString()

  // 1. Search: Gmail returns only message ids, 100 per page
  const ids: string[] = []
  let pageToken: string | undefined
  do {
    const res = await gmail.users.messages.list({
      userId: 'me',
      q: buildQuery(),
      maxResults: 100,
      pageToken
    })
    for (const m of res.data.messages ?? []) if (m.id) ids.push(m.id)
    pageToken = res.data.nextPageToken ?? undefined
  } while (pageToken && ids.length < MAX_PER_SYNC)

  // 2. Skip emails already saved
  const known = new Set(
    ids.length === 0
      ? []
      : db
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

  // Label the new emails and turn them into job cards on the board
  processPendingEmails()

  // Remember when this sync started, so the next one only looks at newer mail
  setSetting(LAST_SYNC_KEY, startedAt)
  return fresh.length
}

// Only one sync at a time: if one is already running (e.g. the 15-minute timer
// fires while you click "Sync Gmail"), both callers wait for the same result.
let running: Promise<number> | null = null

export function syncEmails(): Promise<number> {
  if (!running) {
    running = doSync()
      .then((count) => {
        // Tell every open window that the inbox changed, so it reloads by itself
        for (const win of BrowserWindow.getAllWindows())
          win.webContents.send('emails:updated', count)
        return count
      })
      .finally(() => {
        running = null
      })
  }
  return running
}

export function getLastSyncAt(): string | null {
  return getSetting(LAST_SYNC_KEY)
}

// Saved emails, newest first
export function listEmails(): Email[] {
  return db.select().from(emails).orderBy(desc(emails.receivedAt)).limit(500).all()
}
