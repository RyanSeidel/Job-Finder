import { useEffect, useState } from 'react'
import type { Category, Email } from '../../../main/db/schema'
import { gmailLink, senderName } from '../lib/email'

const DAYS = 30

// The categories that get a count tile, in the order they're shown
const TILES: { category: Category; label: string }[] = [
  { category: 'confirmation', label: 'Confirmations' },
  { category: 'interview', label: 'Interviews' },
  { category: 'rejection', label: 'Rejections' },
  { category: 'offer', label: 'Offers' }
]

// Emails worth acting on: these show up in the "Needs attention" list
const IMPORTANT: Category[] = ['interview', 'offer']

// Dashboard panel: what your job emails say over the last 30 days.
// Loads its own emails and reloads whenever a Gmail sync finishes.
export default function EmailSummary(): React.JSX.Element | null {
  const [list, setList] = useState<Email[]>([])
  // Start of the 30-day window. Worked out when the emails load, not during render:
  // React wants render to give the same result every time, and the current time keeps changing.
  const [cutoff, setCutoff] = useState('')

  useEffect(() => {
    function load(): void {
      window.api.listEmails().then((emails) => {
        setCutoff(new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString())
        setList(emails)
      })
    }
    load()
    // Same signal the Inbox listens to: fires after every sync, including the 15-minute one
    return window.api.onEmailsUpdated(load)
  }, [])

  // Only emails from the last 30 days. ISO timestamps can be compared as plain text.
  const recent = list.filter((e) => e.receivedAt >= cutoff)

  // No emails at all (e.g. Gmail not connected yet): show nothing rather than a row of zeros
  if (list.length === 0) return null

  const count = (category: Category): number =>
    recent.filter((e) => e.classification === category).length

  // listEmails() is already sorted newest first, so the first 5 are the latest
  const attention = recent
    .filter((e) => e.classification && IMPORTANT.includes(e.classification))
    .slice(0, 5)

  return (
    <div className="email-summary">
      <h2>Email activity (last {DAYS} days)</h2>

      <div className="email-tiles">
        {TILES.map((t) => (
          <div key={t.category} className={`tile email-tile ${t.category}`}>
            <div className="tile-num">{count(t.category)}</div>
            <div className="tile-label">{t.label}</div>
          </div>
        ))}
      </div>

      <h3>Needs attention</h3>
      {attention.length === 0 ? (
        <p className="count">No interview or offer emails right now. Keep applying!</p>
      ) : (
        <ul className="attention-list">
          {attention.map((e) => (
            <li key={e.id}>
              <span className={`badge ${e.classification}`}>{e.classification}</span>
              <a href={gmailLink(e.gmailId)} target="_blank" rel="noreferrer">
                <strong>{senderName(e.from)}</strong> · {e.subject}
              </a>
              <span className="count">{new Date(e.receivedAt).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
