import * as XLSX from 'xlsx'
import type { AppState, Station } from './types'
import { minutesToLabel } from './types'

type Cell = string | number | null

function projectTitle(state: AppState, pid: string | null): string {
  if (!pid) return ''
  return state.projects.find((p) => p.id === pid)?.title ?? ''
}
function projectUrl(state: AppState, pid: string | null): string {
  if (!pid) return ''
  return state.projects.find((p) => p.id === pid)?.url ?? ''
}

function roomName(state: AppState, s: Station): string {
  const track = state.tracks.find((t) => t.id === s.trackId)
  if (track?.online) return 'ONLINE'
  return state.rooms.find((r) => r.id === s.roomId)?.name ?? ''
}

/** Room header row + merge ranges for consecutive stations sharing a room. */
function roomHeader(state: AppState): { row: Cell[]; merges: XLSX.Range[] } {
  const row: Cell[] = ['Time']
  const merges: XLSX.Range[] = []
  let i = 0
  while (i < state.stations.length) {
    const name = roomName(state, state.stations[i])
    let j = i
    while (j + 1 < state.stations.length && roomName(state, state.stations[j + 1]) === name) j++
    row.push(name)
    for (let k = i + 1; k <= j; k++) row.push(null)
    if (j > i) merges.push({ s: { r: 0, c: i + 1 }, e: { r: 0, c: j + 1 } })
    i = j + 1
  }
  return { row, merges }
}

function scheduleSheet(state: AppState, internal: boolean): XLSX.WorkSheet {
  const { schedule, stations } = state
  const rows: Cell[][] = []
  const { row: roomsRow, merges } = roomHeader(state)
  rows.push(roomsRow)
  rows.push(['', ...stations.map((s) => s.name)])
  rows.push(['Station #', ...stations.map((_, i) => i + 1)])
  if (internal) {
    rows.push(['Judges', ...stations.map((s) => s.judges.filter(Boolean).join(', '))])
    rows.push([
      'Track',
      ...stations.map((s) => {
        const t = state.tracks.find((t) => t.id === s.trackId)
        return t ? t.name + (t.online ? ' (online)' : '') : ''
      }),
    ])
  }
  rows.push([])
  if (schedule) {
    schedule.slots.forEach((slot, r) => {
      if (slot.isBreak) {
        rows.push([`${minutesToLabel(slot.minutes)} BREAK`, ...stations.map(() => '')])
      } else {
        rows.push([
          minutesToLabel(slot.minutes),
          ...stations.map((_, c) => projectTitle(state, schedule.assignments[r][c])),
        ])
      }
    })
  }
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!merges'] = merges
  ws['!cols'] = [{ wch: 16 }, ...stations.map(() => ({ wch: 24 }))]
  return ws
}

function scoresheet(state: AppState, station: Station, col: number): XLSX.WorkSheet {
  const { schedule } = state
  const track = state.tracks.find((t) => t.id === station.trackId)
  const judges = station.judges.filter(Boolean)
  const judgeCols = Math.max(1, judges.length)
  const sheet = state.sheets[station.id]

  const rows: Cell[][] = []
  rows.push([station.name, '', roomName(state, station)])
  rows.push([track ? `Track: ${track.name}` : ''])
  rows.push([])
  const header: Cell[] = ['Time', 'Project Name', 'Devpost Link', 'Seen?']
  for (let j = 0; j < judgeCols; j++) header.push(`${judges[j] || `Judge ${j + 1}`} Notes`)
  header.push('', 'Top Projects')
  rows.push(header)

  const topLabels = ['1st place:', '2nd place:', '3rd place:']
  let dataRow = 0
  if (schedule) {
    schedule.slots.forEach((slot, r) => {
      const row: Cell[] = []
      if (slot.isBreak) {
        row.push(`${minutesToLabel(slot.minutes)} BREAK`, '', '', '')
        for (let j = 0; j < judgeCols; j++) row.push('')
      } else {
        const pid = schedule.assignments[r][col]
        const entry = sheet?.entries[r]
        row.push(
          minutesToLabel(slot.minutes),
          projectTitle(state, pid),
          projectUrl(state, pid),
          entry?.seen ? 'TRUE' : 'FALSE',
        )
        for (let j = 0; j < judgeCols; j++) row.push(entry?.notes[j] ?? '')
      }
      row.push('')
      if (dataRow < 3) {
        row.push(topLabels[dataRow], sheet?.topPicks[dataRow] ?? '')
      }
      rows.push(row)
      dataRow++
    })
  }
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!cols'] = [
    { wch: 16 },
    { wch: 28 },
    { wch: 40 },
    { wch: 7 },
    ...Array.from({ length: judgeCols }, () => ({ wch: 40 })),
    { wch: 3 },
    { wch: 12 },
    { wch: 24 },
  ]
  return ws
}

function safeSheetName(name: string, used: Set<string>): string {
  let base = name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet'
  let candidate = base
  let n = 2
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${n++})`
    candidate = base.slice(0, 31 - suffix.length) + suffix
  }
  used.add(candidate.toLowerCase())
  return candidate
}

export function buildWorkbook(state: AppState, kind: 'public' | 'internal' | 'scoresheets' | 'all'): XLSX.WorkBook {
  const wb = XLSX.utils.book_new()
  const used = new Set<string>()
  if (kind === 'public' || kind === 'all') {
    XLSX.utils.book_append_sheet(wb, scheduleSheet(state, false), safeSheetName('Public Schedule', used))
  }
  if (kind === 'internal' || kind === 'all') {
    XLSX.utils.book_append_sheet(wb, scheduleSheet(state, true), safeSheetName('Internal Schedule', used))
  }
  if (kind === 'scoresheets' || kind === 'all') {
    state.stations.forEach((s, i) => {
      XLSX.utils.book_append_sheet(wb, scoresheet(state, s, i), safeSheetName(s.name, used))
    })
  }
  return wb
}

export function downloadWorkbook(state: AppState, kind: 'public' | 'internal' | 'scoresheets' | 'all') {
  const wb = buildWorkbook(state, kind)
  const names: Record<typeof kind, string> = {
    public: 'Public Judging Schedule',
    internal: 'Internal Judging Schedule',
    scoresheets: 'Judge Scoresheets',
    all: 'Judging Schedule + Scoresheets',
  }
  const event = state.eventName.trim()
  XLSX.writeFile(wb, `${event ? event + ' - ' : ''}${names[kind]}.xlsx`)
}
