import { ElectronAPI } from '@electron-toolkit/preload'
import type { Application, Email, NewApplication } from '../main/db/schema'

// Copied from main/gmail/auth.ts (importing it would pull googleapis into the window's type check)
type GmailStatus = { connected: boolean; email?: string }

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      listApplications(): Promise<Application[]>
      createApplication(data: NewApplication): Promise<Application>
      updateApplication(id: number, changes: Partial<NewApplication>): Promise<Application>
      deleteApplication(id: number): Promise<void>

      gmailStatus(): Promise<GmailStatus>
      connectGmail(): Promise<string> // resolves to the connected email address
      disconnectGmail(): Promise<void>

      syncGmail(): Promise<number> // resolves to how many new emails were saved
      listEmails(): Promise<Email[]>
      gmailLastSync(): Promise<string | null> // ISO time of the last sync, or null if never
      onEmailsUpdated(callback: (count: number) => void): () => void // returns "stop listening"
    }
  }
}
