import { useEffect, useState } from 'react'
import type { Email } from '../../../main/db/schema'
import { gmailLink, senderName } from '../lib/email'

// Job-related emails pulled from Gmail
export default function Inbox(): React.JSX.Element {
  const [list, setList] = useState<Email[]>([])
  const [lastSync, setLastSync] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    // Load saved emails and the last sync time
    function load(): void {
      window.api.listEmails().then(setList)
      window.api.gmailLastSync().then(setLastSync)
    }
    load()

    // Reload whenever a sync finishes, including the 15-minute background one.
    // Returning the "stop listening" function lets React clean up when you leave the Inbox tab.
    return window.api.onEmailsUpdated(load)
  }, [])

  async function sync(): Promise<void> {
    setSyncing(true)
    setMessage('')
    try {
      const count = await window.api.syncGmail() // the list reloads via onEmailsUpdated
      setMessage(count === 0 ? 'No new emails.' : `${count} new email${count === 1 ? '' : 's'}.`)
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e)
      setMessage(text.replace(/^.*Error: /, ''))
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div>
      <div className="inbox-bar">
        <button onClick={sync} disabled={syncing}>
          {syncing ? 'Syncing…' : 'Sync Gmail'}
        </button>
        <span className="count">
          {lastSync
            ? `Last synced ${new Date(lastSync).toLocaleString()} · syncs every 15 minutes`
            : 'Not synced yet'}
        </span>
        <span>{message}</span>
      </div>

      {list.length === 0 ? (
        <p className="count">No emails yet. Connect Gmail, then click Sync Gmail.</p>
      ) : (
        <ul className="email-list">
          {list.map((e) => (
            <li key={e.id} className="email">
              <div className="email-top">
                <strong>{senderName(e.from)}</strong>
                <span className="email-meta">
                  {/* The class (e.g. "badge interview") picks the badge's color in main.css */}
                  <span className={`badge ${e.classification ?? 'unclassified'}`}>
                    {e.classification ?? 'unclassified'}
                  </span>
                  <span className="count">{new Date(e.receivedAt).toLocaleDateString()}</span>
                </span>
              </div>
              <div>{e.subject}</div>
              <div className="count">{e.snippet}</div>
              {/* Opens this email in Gmail in your normal browser */}
              <a href={gmailLink(e.gmailId)} target="_blank" rel="noreferrer">
                Open in Gmail
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
