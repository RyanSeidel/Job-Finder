import { useEffect, useState } from 'react'

type GmailStatus = { connected: boolean; email?: string }

// Shows "Connect Gmail", or which account is connected
export default function GmailPanel(): React.JSX.Element {
  const [status, setStatus] = useState<GmailStatus | null>(null) // null = still checking
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    window.api
      .gmailStatus()
      .then(setStatus)
      .catch(() => setStatus({ connected: false }))
  }, [])

  async function connect(): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const email = await window.api.connectGmail()
      setStatus({ connected: true, email })
    } catch (e) {
      // Errors from the main process arrive as "Error invoking remote method ...: Error: <message>"
      const message = e instanceof Error ? e.message : String(e)
      setError(message.replace(/^.*Error: /, ''))
    } finally {
      setBusy(false)
    }
  }

  async function disconnect(): Promise<void> {
    await window.api.disconnectGmail()
    setStatus({ connected: false })
  }

  if (!status) return <div className="gmail">Checking Gmail…</div>

  return (
    <div className="gmail">
      {status.connected ? (
        <>
          <span>
            Gmail: <strong>{status.email}</strong>
          </span>
          <button onClick={disconnect}>Disconnect</button>
        </>
      ) : (
        <button onClick={connect} disabled={busy}>
          {busy ? 'Finish signing in in your browser…' : 'Connect Gmail'}
        </button>
      )}
      {error && <div className="error">{error}</div>}
    </div>
  )
}
