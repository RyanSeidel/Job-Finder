import { useDroppable } from '@dnd-kit/core'
import type { ReactNode } from 'react'

type Props = { status: string; count: number; children: ReactNode }

// A board column that cards can be dropped into. Its id is the status name.
export default function Column({ status, count, children }: Props): React.JSX.Element {
  const { setNodeRef, isOver } = useDroppable({ id: status })

  return (
    <section ref={setNodeRef} className={isOver ? 'column over' : 'column'}>
      <h2>
        {status} <span className="count">{count}</span>
      </h2>
      {children}
    </section>
  )
}