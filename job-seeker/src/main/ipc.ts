import { ipcMain } from 'electron'
import { eq, desc } from 'drizzle-orm'
import { db } from './db'
import { applications, type NewApplication } from './db/schema'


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
  ipcMain.handle('apps:update', (_event, id: number, changes: Partial<NewApplication>) =>
    db.update(applications).set(changes).where(eq(applications.id, id)).returning().get()
  )

  // Delete one application
  ipcMain.handle('apps:delete', (_event, id: number) => {
    db.delete(applications).where(eq(applications.id, id)).run()
  })
}