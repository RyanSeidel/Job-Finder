import { useEffect, useState } from 'react'
import type { Email } from '../../../main/db/schema'

// "Acme Careers <jobs@acme.com>" → "Acme Careers"
function senderName(from: string): string {
  return from.replace(/<.*>/, '').replace(/"/g, '').trim() || from
}

// Job-related emails pulled from Gmail
export default function Inbox(): React.JSX.Element {
  const [list, setList] = useState<Email[]>([])
  const [syncing, setSyncing] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    window.api.listEmails().then(setList)
  }, [])

  async function sync(): Promise<void> {
    setSyncing(true)
    setMessage('')
    try {
      const count = await window.api.syncGmail()
      setMessage(count === 0 ? 'No new emails.' : `${count} new email${count === 1 ? '' : 's'}.`)
      setList(await window.api.listEmails())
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
        <span className="count">{message}</span>
      </div>

      {list.length === 0 ? (
        <p className="count">No emails yet. Connect Gmail, then click Sync Gmail.</p>
      ) : (
        <ul className="email-list">
          {list.map((e) => (
            <li key={e.id} className="email">
              <div className="email-top">
                <strong>{senderName(e.from)}</strong>
                <span className="count">{new Date(e.receivedAt).toLocaleDateString()}</span>
              </div>
              <div>{e.subject}</div>
              <div className="count">{e.snippet}</div>
              {/* Opens this email in Gmail in your normal browser */}
              <a
                href={`https://mail.google.com/mail/u/0/#all/${e.gmailId}`}
                target="_blank"
                rel="noreferrer"
              >
                Open in Gmail
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
