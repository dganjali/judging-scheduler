import { useState } from 'react'
import type { TabProps } from '../App'
import type { ScoresheetEntry, StationSheet } from '../types'
import { minutesToLabel } from '../types'

const emptySheet = (): StationSheet => ({ entries: {}, topPicks: ['', '', ''] })

export default function ScoresheetsTab({ state, setState }: TabProps) {
  const { schedule, stations } = state
  const [stationId, setStationId] = useState(stations[0]?.id ?? '')
  const station = stations.find((s) => s.id === stationId) ?? stations[0]

  if (!schedule || !station || schedule.assignments[0]?.length !== stations.length) {
    return (
      <section className="card">
        <h2>Scoresheets</h2>
        <p className="hint">Generate a schedule first — each station then gets its own scoresheet.</p>
      </section>
    )
  }

  const col = stations.indexOf(station)
  const track = state.tracks.find((t) => t.id === station.trackId)
  const judges = station.judges.filter((j) => j.trim())
  const judgeCols = Math.max(1, judges.length)
  const sheet = state.sheets[station.id] ?? emptySheet()

  function patchSheet(fn: (sh: StationSheet) => StationSheet) {
    setState((s) => {
      const cur = s.sheets[station.id] ?? emptySheet()
      return { ...s, sheets: { ...s.sheets, [station.id]: fn(cur) } }
    })
  }
  function patchEntry(row: number, fn: (e: ScoresheetEntry) => ScoresheetEntry) {
    patchSheet((sh) => {
      const cur = sh.entries[row] ?? { seen: false, notes: [] }
      return { ...sh, entries: { ...sh.entries, [row]: fn(cur) } }
    })
  }

  return (
    <section className="card wide">
      <div className="row spread wrap gap">
        <h2>Scoresheets</h2>
        <select value={station.id} onChange={(e) => setStationId(e.target.value)}>
          {stations.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <p className="hint">
        {track?.name}
        {track?.online ? ' · ONLINE' : ''} · Notes only — no numeric scoring. Everything typed here
        is included in the exported workbook, or judges can fill in the export directly.
      </p>

      <div className="row gap top-picks">
        {['1st place', '2nd place', '3rd place'].map((label, i) => (
          <label key={label}>
            {label}
            <input
              list="all-projects"
              value={sheet.topPicks[i] ?? ''}
              placeholder="type a project…"
              onChange={(e) =>
                patchSheet((sh) => {
                  const topPicks = [...sh.topPicks]
                  topPicks[i] = e.target.value
                  return { ...sh, topPicks }
                })
              }
            />
          </label>
        ))}
        <datalist id="all-projects">
          {state.projects
            .filter((p) => p.submitted)
            .map((p) => (
              <option key={p.id} value={p.title} />
            ))}
        </datalist>
      </div>

      <div className="scroll-x">
        <table className="sheet">
          <thead>
            <tr>
              <th className="time-col">Time</th>
              <th>Project</th>
              <th>Devpost</th>
              <th>Seen?</th>
              {Array.from({ length: judgeCols }, (_, j) => (
                <th key={j}>{judges[j] || `Judge ${j + 1}`} notes</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {schedule.slots.map((slot, r) => {
              if (slot.isBreak)
                return (
                  <tr key={r} className="break-row">
                    <td className="time-col">{minutesToLabel(slot.minutes)} BREAK</td>
                    <td colSpan={3 + judgeCols} />
                  </tr>
                )
              const pid = schedule.assignments[r][col]
              const project = pid ? state.projects.find((p) => p.id === pid) : undefined
              const entry = sheet.entries[r]
              return (
                <tr key={r} className={project ? '' : 'muted'}>
                  <td className="time-col">{minutesToLabel(slot.minutes)}</td>
                  <td>{project?.title ?? '—'}</td>
                  <td>
                    {project?.url && (
                      <a href={project.url} target="_blank" rel="noreferrer">
                        link
                      </a>
                    )}
                  </td>
                  <td className="center">
                    <input
                      type="checkbox"
                      checked={entry?.seen ?? false}
                      onChange={(e) => patchEntry(r, (en) => ({ ...en, seen: e.target.checked }))}
                    />
                  </td>
                  {Array.from({ length: judgeCols }, (_, j) => (
                    <td key={j}>
                      <textarea
                        rows={1}
                        value={entry?.notes[j] ?? ''}
                        placeholder="notes…"
                        onChange={(e) =>
                          patchEntry(r, (en) => {
                            const notes = [...en.notes]
                            notes[j] = e.target.value
                            return { ...en, notes }
                          })
                        }
                      />
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
