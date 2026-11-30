import { ipcMain } from 'electron'
import { eq, desc } from 'drizzle-orm'
import { db } from './db'
import { applications, type NewApplication } from './db/schema'
import { connectGmail, disconnectGmail, gmailStatus } from './gmail/auth'
import { listEmails, syncEmails } from './gmail/sync'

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
  ipcMain.handle('gmail:connect', () => connectGmail())
  ipcMain.handle('gmail:disconnect', () => disconnectGmail())

  // Gmail: fetch new job emails, and list the saved ones
  ipcMain.handle('gmail:sync', () => syncEmails())
  ipcMain.handle('emails:list', () => listEmails())
}