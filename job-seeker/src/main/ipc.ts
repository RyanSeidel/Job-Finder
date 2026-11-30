import { ipcMain } from 'electron'
import { eq, desc } from 'drizzle-orm'
import { db } from './db'
import { applications, type NewApplication } from './db/schema'
import { connectGmail, disconnectGmail, gmailStatus } from './gmail/auth'
import { getLastSyncAt, listEmails, syncEmails } from './gmail/sync'
import { deleteSetting } from './db/settings'

//
// This is the Answer requests for information
//

// Each handler answers one named request from the window.
export function registerIpc(): void {
  // Get all applications, newest first
  ipcMain.handle('apps:list', () =>
    db.select().from(applications).orderBy(desc(applications.createdAt)).all()
  )

  // Add a new application and return the saved row (with its new id)
  ipcMain.handle('apps:create', (_event, data: NewApplication) =>
    db.insert(applications).values(data).returning().get()
  )

  // Change some fields of one application, e.g. { status: 'interviewing' }
  ipcMain.handle('apps:update', (_event, id: number, changes: Partial<NewApplication>) => {
    const updates = { ...changes }

    // The first time a job moves to "applied", record today's date (YYYY-MM-DD)
    if (updates.status === 'applied' && !updates.appliedAt) {
      const current = db.select().from(applications).where(eq(applications.id, id)).get()
      if (current && !current.appliedAt) {
        // Local date as YYYY-MM-DD (toISOString would use UTC and can be off by a day)
        updates.appliedAt = new Date().toLocaleDateString('en-CA')
      }
    }

    return db.update(applications).set(updates).where(eq(applications.id, id)).returning().get()
  })

  // Delete one application
  ipcMain.handle('apps:delete', (_event, id: number) => {
    db.delete(applications).where(eq(applications.id, id)).run()
  })

  // Gmail: is it connected (and as whom), sign in, sign out
  ipcMain.handle('gmail:status', () => gmailStatus())
  ipcMain.handle('gmail:connect', async () => {
    const email = await connectGmail()
    // Start the first sync right away, in the background (don't make the window wait)
    syncEmails().catch((error) => console.error('First Gmail sync failed:', error))
    return email
  })
  ipcMain.handle('gmail:disconnect', () => {
    disconnectGmail()
    deleteSetting('gmail.lastSyncAt') // so reconnecting does a full 90-day sync again
  })

  // Gmail: fetch new job emails, list the saved ones, and when the last sync happened
  ipcMain.handle('gmail:sync', () => syncEmails())
  ipcMain.handle('emails:list', () => listEmails())
  ipcMain.handle('gmail:lastSync', () => getLastSyncAt())
}
