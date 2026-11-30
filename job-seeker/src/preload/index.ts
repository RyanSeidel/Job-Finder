import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { Application, Email, NewApplication } from '../main/db/schema'
import type { GmailStatus } from '../main/gmail/auth'

// The ONLY things the window is allowed to call. Each one sends a named request to main.
const api = {
  listApplications: (): Promise<Application[]> => ipcRenderer.invoke('apps:list'),
  createApplication: (data: NewApplication): Promise<Application> =>
    ipcRenderer.invoke('apps:create', data),
  updateApplication: (id: number, changes: Partial<NewApplication>): Promise<Application> =>
    ipcRenderer.invoke('apps:update', id, changes),
  deleteApplication: (id: number): Promise<void> => ipcRenderer.invoke('apps:delete', id),

  gmailStatus: (): Promise<GmailStatus> => ipcRenderer.invoke('gmail:status'),
  connectGmail: (): Promise<string> => ipcRenderer.invoke('gmail:connect'),
  disconnectGmail: (): Promise<void> => ipcRenderer.invoke('gmail:disconnect'),

  syncGmail: (): Promise<number> => ipcRenderer.invoke('gmail:sync'),
  listEmails: (): Promise<Email[]> => ipcRenderer.invoke('emails:list')
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}