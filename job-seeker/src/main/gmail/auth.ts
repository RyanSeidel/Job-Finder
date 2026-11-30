import { app, safeStorage, shell } from 'electron'
import { createServer } from 'http'
import type { AddressInfo } from 'net'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { google } from 'googleapis'

type OAuthClient = InstanceType<typeof google.auth.OAuth2>
type Tokens = OAuthClient['credentials']

export type GmailStatus = { connected: boolean; email?: string }

// Read-only: the app can never send, change, or delete email
const SCOPES = ['https://www.googleapis.com/auth/gmail.readonly']

// Where the encrypted sign-in token is saved (next to the database)
const tokenPath = (): string => join(app.getPath('userData'), 'gmail-token.bin')

// Read client_id / client_secret from google-credentials.json.
// Looks in the app's data folder first (for the installed .exe), then the project folder (for dev).
function loadClientSecrets(): { clientId: string; clientSecret: string } {
  const candidates = [
    join(app.getPath('userData'), 'google-credentials.json'),
    join(app.getAppPath(), 'google-credentials.json')
  ]
  const file = candidates.find((p) => existsSync(p))
  if (!file) throw new Error('google-credentials.json not found. Put it in the job-seeker folder.')

  const json = JSON.parse(readFileSync(file, 'utf8'))
  if (!json.installed) throw new Error('google-credentials.json must be a "Desktop app" client.')
  return { clientId: json.installed.client_id, clientSecret: json.installed.client_secret }
}

// Tokens are encrypted with Windows' own encryption (DPAPI), so only your Windows account can read them
function saveTokens(tokens: Tokens): void {
  writeFileSync(tokenPath(), safeStorage.encryptString(JSON.stringify(tokens)))
}

function loadTokens(): Tokens | null {
  if (!existsSync(tokenPath())) return null
  try {
    return JSON.parse(safeStorage.decryptString(readFileSync(tokenPath())))
  } catch {
    return null // file is damaged or from another Windows account
  }
}

function makeClient(redirectUri?: string): OAuthClient {
  const { clientId, clientSecret } = loadClientSecrets()
  const client = new google.auth.OAuth2(clientId, clientSecret, redirectUri)
  // Access tokens expire after an hour; the library refreshes them automatically.
  // Save each new one, keeping the long-lived refresh token.
  client.on('tokens', (fresh) => saveTokens({ ...client.credentials, ...fresh }))
  return client
}

// A ready-to-use Gmail client, or null if you haven't connected yet
export function getGmailClient(): OAuthClient | null {
  const tokens = loadTokens()
  if (!tokens?.refresh_token) return null
  const client = makeClient()
  client.setCredentials(tokens)
  return client
}

async function getEmailAddress(client: OAuthClient): Promise<string> {
  const gmail = google.gmail({ version: 'v1', auth: client })
  const res = await gmail.users.getProfile({ userId: 'me' })
  return res.data.emailAddress ?? 'unknown'
}

export async function gmailStatus(): Promise<GmailStatus> {
  const client = getGmailClient()
  if (!client) return { connected: false }
  try {
    return { connected: true, email: await getEmailAddress(client) }
  } catch {
    // Token was revoked or expired (in Testing mode Google expires it after 7 days)
    return { connected: false }
  }
}

// Sign in with Google:
// 1. start a tiny web server on a random local port
// 2. open Google's sign-in page in your normal browser
// 3. Google redirects back to http://127.0.0.1:<port>?code=... after you approve
// 4. swap that code for tokens and save them
export async function connectGmail(): Promise<string> {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve)) // port 0 = any free port
  const port = (server.address() as AddressInfo).port
  const redirectUri = `http://127.0.0.1:${port}`

  try {
    const client = makeClient(redirectUri)

    const code = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Google sign-in timed out.')), 5 * 60_000)

      server.on('request', (req, res) => {
        const url = new URL(req.url ?? '/', redirectUri)
        const code = url.searchParams.get('code')
        const error = url.searchParams.get('error')
        if (!code && !error) {
          res.writeHead(404).end() // e.g. the browser asking for a favicon
          return
        }

        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end(
          code
            ? '<h2>Job Finder is connected to Gmail. You can close this tab.</h2>'
            : '<h2>Sign-in was cancelled. You can close this tab.</h2>'
        )
        clearTimeout(timer)
        if (code) resolve(code)
        else reject(new Error('Google sign-in was cancelled.'))
      })

      const authUrl = client.generateAuthUrl({
        access_type: 'offline', // ask for a refresh token so you stay signed in
        prompt: 'consent', // always return a refresh token, even on re-connect
        scope: SCOPES
      })
      shell.openExternal(authUrl)
    })

    const { tokens } = await client.getToken(code)
    client.setCredentials(tokens)
    saveTokens(tokens)
    return await getEmailAddress(client)
  } finally {
    server.close()
  }
}

export function disconnectGmail(): void {
  rmSync(tokenPath(), { force: true })
}
