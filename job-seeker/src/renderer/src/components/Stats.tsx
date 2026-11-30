import type { Application } from '../../../main/db/schema'

type Props = { apps: Application[] }

// Local date as YYYY-MM-DD (en-CA happens to use that format)
function ymd(d: Date): string {
  return d.toLocaleDateString('en-CA')
}

// The Monday that starts the week containing this date
function weekStart(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00') // local midnight, not UTC
  const daysSinceMonday = (d.getDay() + 6) % 7 // getDay(): Sun=0, Mon=1 … so shift to Mon=0
  d.setDate(d.getDate() - daysSinceMonday)
  return ymd(d)
}

export default function Stats({ apps }: Props): React.JSX.Element {
  // Count applications per week, using the applied date
  const perWeek = new Map<string, number>()
  for (const a of apps) {
    if (!a.appliedAt) continue
    const week = weekStart(a.appliedAt)
    perWeek.set(week, (perWeek.get(week) ?? 0) + 1)
  }

  // The last 8 weeks, oldest first, including weeks with zero
  const thisWeek = weekStart(ymd(new Date()))
  const weeks: { start: string; count: number }[] = []
  for (let i = 7; i >= 0; i--) {
    const d = new Date(thisWeek + 'T00:00:00')
    d.setDate(d.getDate() - i * 7)
    const start = ymd(d)
    weeks.push({ start, count: perWeek.get(start) ?? 0 })
  }
  const tallest = Math.max(1, ...weeks.map((w) => w.count)) // at least 1, to avoid dividing by 0

  const tiles = [
    { label: 'Total tracked', value: apps.length },
    { label: 'Applied this week', value: weeks[weeks.length - 1].count },
    {
      label: 'In progress',
      value: apps.filter((a) => a.status === 'applied' || a.status === 'interviewing').length
    },
    { label: 'Offers', value: apps.filter((a) => a.status === 'offer').length }
  ]

  return (
    <div className="stats">
      <div className="tiles">
        {tiles.map((t) => (
          <div key={t.label} className="tile">
            <div className="tile-num">{t.value}</div>
            <div className="tile-label">{t.label}</div>
          </div>
        ))}
      </div>

      <div className="weekly">
        <h2>Applications per week</h2>
        <div className="bars">
          {weeks.map((w) => (
            <div key={w.start} className="bar-col" title={`Week of ${w.start}: ${w.count}`}>
              <div className="bar-num">{w.count || ''}</div>
              <div className="bar" style={{ height: `${(w.count / tallest) * 80}px` }} />
              <div className="bar-label">{w.start.slice(5)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
