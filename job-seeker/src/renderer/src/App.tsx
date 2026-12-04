import { useEffect, useState } from 'react'
import { DndContext, type DragEndEvent } from '@dnd-kit/core'
import type { Application, NewApplication, Status } from '../../main/db/schema'
import Column from './components/Column'
import EmailSummary from './components/EmailSummary'
import GmailPanel from './components/GmailPanel'
import Inbox from './components/Inbox'
import JobCard from './components/JobCard'
import Stats from './components/Stats'

// Same list as schema.ts. Copied (not imported) so database code isn't bundled into the window.
const STATUSES: Status[] = ['saved', 'applied', 'interviewing', 'offer', 'rejected', 'ghosted']

function App(): React.JSX.Element {
  const [apps, setApps] = useState<Application[]>([])
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [url, setUrl] = useState('')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'board' | 'inbox'>('board') // which tab is showing

  async function refresh(): Promise<void> {
    setApps(await window.api.listApplications())
  }

  useEffect(() => {
    const load = (): void => {
      window.api.listApplications().then(setApps)
    }
    load()
    // A Gmail sync can add or move job cards, so reload the board after each one
    return window.api.onEmailsUpdated(load)
  }, [])

  async function handleAdd(e: React.FormEvent): Promise<void> {
    e.preventDefault()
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

  // Used for both status changes and the edit form
  async function updateJob(id: number, changes: Partial<NewApplication>): Promise<void> {
    await window.api.updateApplication(id, changes)
    await refresh()
  }

  async function handleDelete(id: number): Promise<void> {
    if (!confirm('Delete this job?')) return
    await window.api.deleteApplication(id)
    await refresh()
  }

  // A card was dropped: over.id is the column's status, active.id is the job's id
  async function handleDragEnd(event: DragEndEvent): Promise<void> {
    const { active, over } = event
    if (!over) return // dropped outside any column
    const id = Number(active.id)
    const newStatus = over.id as Status
    const job = apps.find((a) => a.id === id)
    if (!job || job.status === newStatus) return

    // Move it on screen immediately, then save (avoids the card jumping back for a moment)
    setApps((prev) => prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a)))
    await updateJob(id, { status: newStatus })
  }

  // Jobs matching the search box (company, role, or notes; case doesn't matter)
  const q = query.trim().toLowerCase()
  const shown = q
    ? apps.filter((a) =>
        [a.company, a.role, a.notes ?? ''].some((text) => text.toLowerCase().includes(q))
      )
    : apps

  return (
    <div>
      <header className="header">
        <h1>Job Finder</h1>
        <GmailPanel />
      </header>

      <nav className="tabs">
        <button className={view === 'board' ? 'active' : ''} onClick={() => setView('board')}>
          Board
        </button>
        <button className={view === 'inbox' ? 'active' : ''} onClick={() => setView('inbox')}>
          Inbox
        </button>
      </nav>

      {view === 'inbox' ? (
        <Inbox />
      ) : (
        <>
          <form className="add-form" onSubmit={handleAdd}>
            <input
              placeholder="Company"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
            <input placeholder="Role" value={role} onChange={(e) => setRole(e.target.value)} />
            <input
              placeholder="Job URL (optional)"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <button type="submit">Add job</button>
          </form>

          <Stats apps={apps} />
          <EmailSummary />

          <input
            className="search"
            placeholder="Search company, role, notes…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <DndContext onDragEnd={handleDragEnd}>
            <div className="board">
              {STATUSES.map((status) => {
                const inColumn = shown.filter((a) => a.status === status)
                return (
                  <Column key={status} status={status} count={inColumn.length}>
                    {inColumn.map((a) => (
                      <JobCard
                        key={a.id}
                        job={a}
                        statuses={STATUSES}
                        onSave={updateJob}
                        onDelete={handleDelete}
                      />
                    ))}
                  </Column>
                )
              })}
            </div>
          </DndContext>
        </>
      )}
    </div>
  )
}

export default App
