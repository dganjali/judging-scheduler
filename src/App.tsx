import { useEffect, useState } from 'react'
import type { AppState } from './types'
import { uid } from './types'
import ProjectsTab from './tabs/ProjectsTab'
import SetupTab from './tabs/SetupTab'
import ScheduleTab from './tabs/ScheduleTab'
import ScoresheetsTab from './tabs/ScoresheetsTab'
import ExportTab from './tabs/ExportTab'

const STORAGE_KEY = 'judging-scheduler-v1'

function defaultState(): AppState {
  const roomA = { id: uid(), name: 'Room A' }
  const main = { id: uid(), name: 'Main Track', prize: null, online: false, timesJudged: 1 }
  return {
    eventName: '',
    projects: [],
    rooms: [roomA],
    tracks: [main],
    stations: [
      { id: uid(), name: 'Main Track 1', trackId: main.id, roomId: roomA.id, judges: [] },
      { id: uid(), name: 'Main Track 2', trackId: main.id, roomId: roomA.id, judges: [] },
    ],
    timing: { startTime: '10:00', endTime: '13:00', slotMinutes: 8, breakCount: 1, breakMinutes: 10 },
    schedule: null,
    sheets: {},
  }
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return { ...defaultState(), ...JSON.parse(raw) }
  } catch {
    /* corrupted storage — start fresh */
  }
  return defaultState()
}

const TABS = ['1 · Projects', '2 · Setup', '3 · Schedule', '4 · Scoresheets', '5 · Export'] as const

export default function App() {
  const [state, setState] = useState<AppState>(loadState)
  const [tab, setTab] = useState(0)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* storage full — keep working in memory */
    }
  }, [state])

  const submitted = state.projects.filter((p) => p.submitted).length

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">🗓️</span>
          <div>
            <h1>Judging Scheduler</h1>
            <p className="sub">Devpost import → schedule → scoresheets → export</p>
          </div>
        </div>
        <input
          className="event-name"
          placeholder="Event name (used in export filenames)"
          value={state.eventName}
          onChange={(e) => setState((s) => ({ ...s, eventName: e.target.value }))}
        />
        <div className="stats">
          <span className="pill">{submitted} submitted</span>
          <span className="pill">{state.stations.length} stations</span>
          <span className="pill">{state.rooms.length} rooms</span>
        </div>
      </header>

      <nav className="tabs">
        {TABS.map((t, i) => (
          <button key={t} className={i === tab ? 'tab active' : 'tab'} onClick={() => setTab(i)}>
            {t}
          </button>
        ))}
        <button
          className="tab reset"
          onClick={() => {
            if (confirm('Reset everything? This clears projects, setup, schedule and notes.')) {
              setState(defaultState())
              setTab(0)
            }
          }}
        >
          Reset
        </button>
      </nav>

      <main>
        {tab === 0 && <ProjectsTab state={state} setState={setState} />}
        {tab === 1 && <SetupTab state={state} setState={setState} />}
        {tab === 2 && <ScheduleTab state={state} setState={setState} />}
        {tab === 3 && <ScoresheetsTab state={state} setState={setState} />}
        {tab === 4 && <ExportTab state={state} setState={setState} />}
      </main>
    </div>
  )
}

export interface TabProps {
  state: AppState
  setState: React.Dispatch<React.SetStateAction<AppState>>
}
