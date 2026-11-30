import { ElectronAPI } from '@electron-toolkit/preload'
import type { Application, NewApplication } from '../main/db/schema'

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
    }
  }
}
