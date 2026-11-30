import { useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import type { Application, NewApplication, Status } from '../../../main/db/schema'

// Props: the inputs this component receives from its parent (App)
type Props = {
  job: Application
  statuses: Status[]
  onSave: (id: number, changes: Partial<NewApplication>) => Promise<void>
  onDelete: (id: number) => Promise<void>
}

export default function JobCard({ job, statuses, onSave, onDelete }: Props): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState('')
  const [appliedAt, setAppliedAt] = useState('')
  const [notes, setNotes] = useState('')

  // Lets this card be dragged; its id is the job's id
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: job.id })
  const style = {
    transform: CSS.Translate.toString(transform),
    position: 'relative' as const,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.8 : 1
  }

  // Copy the job's current values into the form each time you start editing
  function startEdit(): void {
    setUrl(job.url ?? '')
    setAppliedAt(job.appliedAt ?? '')
    setNotes(job.notes ?? '')
    setEditing(true)
  }

  async function save(): Promise<void> {
    await onSave(job.id, {
      url: url.trim() || null,
      appliedAt: appliedAt || null,
      notes: notes.trim() || null
    })
    setEditing(false)
  }

  return (
    <div ref={setNodeRef} style={style} className="card">
      {/* Drag handle: only this starts a drag, so buttons and text boxes still work */}
      <span className="handle" {...listeners} {...attributes} title="Drag to move">
        ⠿
      </span>
      <strong>{job.company}</strong>
      <div>{job.role}</div>
      {job.appliedAt && <div className="count">Applied {job.appliedAt}</div>}

      {editing ? (
        <div className="edit">
          <label>
            Job URL
            <input value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
          <label>
            Applied on
            <input type="date" value={appliedAt} onChange={(e) => setAppliedAt(e.target.value)} />
          </label>
          <label>
            Notes
            <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div className="card-actions">
            <button onClick={save}>Save</button>
            <button onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <>
          {job.notes && <p className="notes">{job.notes}</p>}
          {job.url && (
            <a href={job.url} target="_blank" rel="noreferrer">
              View posting
            </a>
          )}
          <div className="card-actions">
            <select
              value={job.status}
              onChange={(e) => onSave(job.id, { status: e.target.value as Status })}
            >
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button onClick={startEdit}>Edit</button>
            <button onClick={() => onDelete(job.id)}>Delete</button>
          </div>
        </>
      )}
    </div>
  )
}