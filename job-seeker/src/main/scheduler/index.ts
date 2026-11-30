import { getGmailClient } from '../gmail/auth'
import { syncEmails } from '../gmail/sync'

const FIFTEEN_MINUTES = 15 * 60 * 1000

// Sync Gmail in the background. Does nothing if Gmail isn't connected.
async function backgroundSync(): Promise<void> {
  try {
    if (!getGmailClient()) return
    const count = await syncEmails()
    if (count > 0) console.log(`Background Gmail sync: ${count} new email(s)`)
  } catch (error) {
    // e.g. no internet, or Google expired the sign-in. Try again next time.
    console.error('Background Gmail sync failed:', error)
  }
}

// Called once when the app starts: sync now, then every 15 minutes while the app is open
export function startScheduler(): void {
  backgroundSync()
  setInterval(backgroundSync, FIFTEEN_MINUTES)
}
