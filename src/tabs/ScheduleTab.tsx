import { useMemo, useState } from 'react'
import type { TabProps } from '../App'
import type { AppState, Station } from '../types'
import { minutesToLabel } from '../types'
import { findConflicts, generateSchedule, trackPool } from '../schedule'

function roomLabel(state: AppState, st: Station): string {
  const track = state.tracks.find((t) => t.id === st.trackId)
  if (track?.online) return 'ONLINE'
  return state.rooms.find((r) => r.id === st.roomId)?.name ?? '—'
}

export default function ScheduleTab({ state, setState }: TabProps) {
  const [view, setView] = useState<'internal' | 'public'>('internal')
  const { schedule, stations } = state

  const conflicts = useMemo(() => (schedule ? findConflicts(schedule) : new Set<string>()), [schedule])

  const poolByStation = useMemo(
    () =>
      stations.map((st) => {
        const track = state.tracks.find((t) => t.id === st.trackId)
        return track ? trackPool(track, state.projects) : []
      }),
    [stations, state.tracks, state.projects],
  )

  const stale = schedule !== null && schedule.assignments[0]?.length !== stations.length

  function generate() {
    if (schedule && !confirm('Regenerate the schedule? Manual edits and scoresheet notes will be replaced.')) return
    setState((s) => ({ ...s, schedule: generateSchedule(s), sheets: {} }))
  }

  if (!state.projects.some((p) => p.submitted)) {
    return (
      <section className="card">
        <h2>Schedule</h2>
        <p className="hint">No submitted projects yet — start in the Projects tab.</p>
      </section>
    )
  }

  // Group consecutive stations by room label for the header band.
  const groups: { label: string; span: number }[] = []
  for (const st of stations) {
    const label = roomLabel(state, st)
    const last = groups[groups.length - 1]
    if (last && last.label === label) last.span++
    else groups.push({ label, span: 1 })
  }

  const unplacedMsgs =
    schedule &&
    Object.entries(schedule.unplaced).map(([trackId, pids]) => {
      const track = state.tracks.find((t) => t.id === trackId)
      const titles = pids.map((pid) => state.projects.find((p) => p.id === pid)?.title ?? pid)
      return `${track?.name ?? trackId}: could not place ${titles.join(', ')} — add stations, widen the time window, or place them by hand.`
    })

  return (
    <section className="card wide">
      <div className="row spread wrap gap">
        <h2>Schedule</h2>
        <div className="row gap">
          <div className="seg">
            <button className={view === 'internal' ? 'on' : ''} onClick={() => setView('internal')}>
              Internal
            </button>
            <button className={view === 'public' ? 'on' : ''} onClick={() => setView('public')}>
              Public preview
            </button>
          </div>
          <button onClick={generate}>{schedule ? '↻ Regenerate' : '⚡ Generate schedule'}</button>
        </div>
      </div>

      {stale && (
        <p className="error">Stations changed since this schedule was generated — regenerate it.</p>
      )}
      {unplacedMsgs && unplacedMsgs.length > 0 && (
        <div className="warn">
          {unplacedMsgs.map((m) => (
            <p key={m}>⚠️ {m}</p>
          ))}
        </div>
      )}
      {conflicts.size > 0 && (
        <p className="error">
          {conflicts.size} cell(s) violate the “never same slot or back-to-back” rule (highlighted
          red).
        </p>
      )}

      {!schedule && (
        <p className="hint">
          Generate to fill every station’s timeline. Rules enforced: a project is never in two
          places in the same slot, never in back-to-back slots (a break in between is fine), and
          each copy of a multi-judged project lands on a different station of its track.
        </p>
      )}

      {schedule && !stale && (
        <div className="scroll-x">
          <table className="sched">
            <thead>
              <tr>
                <th className="time-col">Time</th>
                {groups.map((g, i) => (
                  <th key={i} colSpan={g.span} className="room-band">
                    {g.label}
                  </th>
                ))}
              </tr>
              <tr>
                <th className="time-col" />
                {stations.map((st) => (
                  <th key={st.id}>{st.name}</th>
                ))}
              </tr>
              <tr>
                <th className="time-col small">Station #</th>
                {stations.map((st, i) => (
                  <th key={st.id} className="small">
                    {i + 1}
                  </th>
                ))}
              </tr>
              {view === 'internal' && (
                <tr>
                  <th className="time-col small">Judges</th>
                  {stations.map((st) => (
                    <th key={st.id} className="small judges-row">
                      {st.judges.filter((j) => j.trim()).join(', ') || '—'}
                    </th>
                  ))}
                </tr>
              )}
            </thead>
            <tbody>
              {schedule.slots.map((slot, r) =>
                slot.isBreak ? (
                  <tr key={r} className="break-row">
                    <td className="time-col">{minutesToLabel(slot.minutes)} BREAK</td>
                    <td colSpan={stations.length} />
                  </tr>
                ) : (
                  <tr key={r}>
                    <td className="time-col">{minutesToLabel(slot.minutes)}</td>
                    {stations.map((st, c) => {
                      const pid = schedule.assignments[r][c]
                      const bad = conflicts.has(`${r}:${c}`)
                      if (view === 'public') {
                        const title = state.projects.find((p) => p.id === pid)?.title ?? ''
                        return (
                          <td key={st.id} className={bad ? 'bad' : ''}>
                            {title}
                          </td>
                        )
                      }
                      return (
                        <td key={st.id} className={bad ? 'bad' : ''}>
                          <select
                            value={pid ?? ''}
                            onChange={(e) =>
                              setState((s) => {
                                if (!s.schedule) return s
                                const assignments = s.schedule.assignments.map((row) => [...row])
                                assignments[r][c] = e.target.value || null
                                return { ...s, schedule: { ...s.schedule, assignments } }
                              })
                            }
                          >
                            <option value="">—</option>
                            {poolByStation[c].map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                        </td>
                      )
                    })}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
