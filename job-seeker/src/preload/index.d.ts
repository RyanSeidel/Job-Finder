import { ElectronAPI } from '@electron-toolkit/preload'
import type { Application, NewApplication } from '../main/db/schema'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      listApplications(): Promise<Application[]>
      createApplication(data: NewApplication): Promise<Application>
      updateApplication(id: number, changes: Partial<NewApplication>): Promise<Application>
      deleteApplication(id: number): Promise<void>
    }
  }
}