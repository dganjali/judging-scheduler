import { useRef } from 'react'
import type { TabProps } from '../App'
import type { AppState } from '../types'
import { downloadWorkbook } from '../export'

export default function ExportTab({ state, setState }: TabProps) {
  const importRef = useRef<HTMLInputElement>(null)
  const ready = state.schedule !== null

  function exportJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${state.eventName.trim() || 'judging-scheduler'} - project.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function importJson(file: File) {
    try {
      const parsed = JSON.parse(await file.text()) as AppState
      if (!parsed.tracks || !parsed.stations || !parsed.timing) throw new Error('not a project file')
      setState(parsed)
    } catch (e) {
      alert(`Could not load project file: ${e instanceof Error ? e.message : e}`)
    }
  }

  return (
    <div className="grid2">
      <section className="card">
        <h2>Export spreadsheets</h2>
        {!ready && <p className="hint">Generate a schedule first (tab 3).</p>}
        <div className="export-grid">
          <button disabled={!ready} onClick={() => downloadWorkbook(state, 'public')}>
            📢 Public schedule
            <span>One sheet — rooms, stations, times, projects. Safe to share with hackers.</span>
          </button>
          <button disabled={!ready} onClick={() => downloadWorkbook(state, 'internal')}>
            🔒 Internal schedule
            <span>Adds judge names and track/online info per station.</span>
          </button>
          <button disabled={!ready} onClick={() => downloadWorkbook(state, 'scoresheets')}>
            📝 Judge scoresheets
            <span>
              One sheet per station: time, project, Devpost link, Seen?, a notes column per judge,
              and 1st/2nd/3rd place cells.
            </span>
          </button>
          <button disabled={!ready} onClick={() => downloadWorkbook(state, 'all')}>
            📦 Everything
            <span>Public + internal + all scoresheets in a single workbook.</span>
          </button>
        </div>
        <p className="hint">
          All exports are plain .xlsx — upload to Google Sheets or open in Excel and keep editing
          there.
        </p>
      </section>

      <section className="card">
        <h2>Save / load project</h2>
        <p className="hint">
          Everything (projects, setup, schedule, notes) autosaves in this browser. Use a project
          file to move to another machine or keep a backup.
        </p>
        <div className="row gap">
          <button className="secondary" onClick={exportJson}>
            ⬇️ Save project file
          </button>
          <button className="secondary" onClick={() => importRef.current?.click()}>
            ⬆️ Load project file
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json"
            hidden
            onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])}
          />
        </div>
      </section>
    </div>
  )
}
