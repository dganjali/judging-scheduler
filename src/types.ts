export interface Project {
  id: string
  title: string
  url: string
  status: string
  submitted: boolean
  builtWith: string
  submitter: string
  optInPrizes: string[]
}

export interface Room {
  id: string
  name: string
}

export interface Track {
  id: string
  name: string
  /** Opt-In Prize name this track judges, or null for the general pool (all submitted projects). */
  prize: string | null
  online: boolean
  /** How many times each project in this track must be judged. */
  timesJudged: number
}

export interface Station {
  id: string
  name: string
  trackId: string
  /** Room id, or null when the station's track is online. */
  roomId: string | null
  judges: string[]
}

export interface Timing {
  /** "HH:MM" 24h */
  startTime: string
  endTime: string
  slotMinutes: number
  breakCount: number
  breakMinutes: number
}

export interface Slot {
  /** Minutes since midnight. */
  minutes: number
  isBreak: boolean
}

/** assignments[slotIndex][stationIndex] = project id or null. Break rows are all null. */
export interface Schedule {
  slots: Slot[]
  assignments: (string | null)[][]
  /** project ids that could not be placed, per track id */
  unplaced: Record<string, string[]>
}

export interface ScoresheetEntry {
  seen: boolean
  notes: string[]
}

/** Judge-entered data per station: row entries keyed by slot index, plus top picks. */
export interface StationSheet {
  entries: Record<number, ScoresheetEntry>
  topPicks: string[] // [1st, 2nd, 3rd]
}

export interface AppState {
  eventName: string
  projects: Project[]
  rooms: Room[]
  tracks: Track[]
  stations: Station[]
  timing: Timing
  schedule: Schedule | null
  sheets: Record<string, StationSheet> // by station id
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10)
}

export function minutesToLabel(m: number): string {
  const h24 = Math.floor(m / 60) % 24
  const min = m % 60
  const ampm = h24 >= 12 ? 'PM' : 'AM'
  const h = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h}:${String(min).padStart(2, '0')} ${ampm}`
}

export function parseHM(s: string): number {
  const [h, m] = s.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}
