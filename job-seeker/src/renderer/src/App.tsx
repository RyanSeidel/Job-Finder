import { useEffect, useState } from 'react'
import type { Application, Status } from '../../main/db/schema'

// Same list as schema.ts. It's copied (not imported) so database code isn't bundled into the window.
// The `Status[]` type means TypeScript errors if this ever drifts from the schema.
const STATUSES: Status[] = ['saved', 'applied', 'interviewing', 'offer', 'rejected', 'ghosted']

function App(): React.JSX.Element {
  // State: data that, when changed, makes React redraw the screen
  const [apps, setApps] = useState<Application[]>([])
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [url, setUrl] = useState('')

  // Reload the list from the database
  async function refresh(): Promise<void> {
    setApps(await window.api.listApplications())
  }

  // Runs once when the app opens: load saved jobs
  useEffect(() => {
    window.api.listApplications().then(setApps)
  }, [])

  async function handleAdd(e: React.FormEvent): Promise<void> {
    e.preventDefault() // stop the form from reloading the page (browser default)
    if (!company.trim() || !role.trim()) return
    await window.api.createApplication({
      company: company.trim(),
      role: role.trim(),
      url: url.trim() || null
    })
    setCompany('')
    setRole('')
    setUrl('')
    await refresh()
  }

  async function changeStatus(id: number, status: Status): Promise<void> {
    await window.api.updateApplication(id, { status })
    await refresh()
  }

  async function handleDelete(id: number): Promise<void> {
    if (!confirm('Delete this job?')) return
    await window.api.deleteApplication(id)
    await refresh()
  }

  return (
    <div>
      <h1>Job Finder</h1>

      <form className="add-form" onSubmit={handleAdd}>
        <input placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
        <input placeholder="Role" value={role} onChange={(e) => setRole(e.target.value)} />
        <input placeholder="Job URL (optional)" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit">Add job</button>
      </form>

      <div className="board">
        {STATUSES.map((status) => {
          const inColumn = apps.filter((a) => a.status === status)
          return (
            <section key={status} className="column">
              <h2>
                {status} <span className="count">{inColumn.length}</span>
              </h2>

              {inColumn.map((a) => (
                <div key={a.id} className="card">
                  <strong>{a.company}</strong>
                  <div>{a.role}</div>
                  {a.appliedAt && <div className="count">Applied {a.appliedAt}</div>}
                  {a.url && (
                    <a href={a.url} target="_blank" rel="noreferrer">
                      View posting
                    </a>
                  )}
                  <div className="card-actions">
                    <select
                      value={a.status}
                      onChange={(e) => changeStatus(a.id, e.target.value as Status)}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <button onClick={() => handleDelete(a.id)}>Delete</button>
                  </div>
                </div>
              ))}
            </section>
          )
        })}
      </div>
    </div>
  )
}

export default App