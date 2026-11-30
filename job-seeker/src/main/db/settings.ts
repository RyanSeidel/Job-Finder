import { eq } from 'drizzle-orm'
import { db } from '.'
import { settings } from './schema'

// Small helpers for the key → value settings table

export function getSetting(key: string): string | null {
  return db.select().from(settings).where(eq(settings.key, key)).get()?.value ?? null
}

export function setSetting(key: string, value: string): void {
  db.insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } }) // update if the key exists
    .run()
}

export function deleteSetting(key: string): void {
  db.delete(settings).where(eq(settings.key, key)).run()
}
