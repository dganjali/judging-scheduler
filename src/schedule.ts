import type { AppState, Project, Schedule, Slot, Station, Track } from './types'
import { parseHM } from './types'

/** Build the timeline: judging slots with breaks distributed evenly between them. */
export function buildSlots(timing: AppState['timing']): Slot[] {
  const start = parseHM(timing.startTime)
  const end = parseHM(timing.endTime)
  const total = end - start
  if (total <= 0 || timing.slotMinutes <= 0) return []

  const breakCount = Math.max(0, timing.breakCount)
  const judgingMinutes = total - breakCount * timing.breakMinutes
  const judgingCount = Math.floor(judgingMinutes / timing.slotMinutes)
  if (judgingCount <= 0) return []

  // Distribute breaks evenly: after every ceil(judgingCount / (breakCount+1)) judging slots.
  const per = Math.ceil(judgingCount / (breakCount + 1))
  const slots: Slot[] = []
  let t = start
  let sinceBreak = 0
  let breaksLeft = breakCount
  for (let i = 0; i < judgingCount; i++) {
    if (breaksLeft > 0 && sinceBreak === per) {
      slots.push({ minutes: t, isBreak: true })
      t += timing.breakMinutes
      breaksLeft--
      sinceBreak = 0
    }
    slots.push({ minutes: t, isBreak: false })
    t += timing.slotMinutes
    sinceBreak++
  }
  return slots
}

export function trackPool(track: Track, projects: Project[]): Project[] {
  const submitted = projects.filter((p) => p.submitted)
  if (track.prize === null) return submitted
  return submitted.filter((p) => p.optInPrizes.includes(track.prize!))
}

/**
 * Generate the full schedule.
 *
 * Hard constraints:
 *  - a project never appears in two stations in the same time slot
 *  - a project never appears in two adjacent rows of the timeline (a break row
 *    between two judging slots breaks adjacency, matching how organizers use breaks)
 *  - within a track, a project is judged `timesJudged` times, at distinct stations
 *    when the track has more than one station
 */
export function generateSchedule(state: AppState): Schedule {
  const { tracks, stations, projects } = state
  const slots = buildSlots(state.timing)
  const nRows = slots.length
  const nCols = stations.length
  const assignments: (string | null)[][] = Array.from({ length: nRows }, () =>
    Array<string | null>(nCols).fill(null),
  )
  // busy[row] = set of project ids placed in that row
  const busy: Set<string>[] = Array.from({ length: nRows }, () => new Set())
  const unplaced: Record<string, string[]> = {}

  const stationIdx = new Map(stations.map((s, i) => [s.id, i]))

  // Per-station queues. For each track, expand pool × timesJudged and deal
  // copies round-robin so each copy of a project lands on a different station.
  const queues: Project[][] = stations.map(() => [])
  for (const track of tracks) {
    const cols: Station[] = stations.filter((s) => s.trackId === track.id)
    if (cols.length === 0) continue
    const pool = trackPool(track, projects)
    const times = Math.max(1, track.timesJudged)
    for (let round = 0; round < times; round++) {
      pool.forEach((p, i) => {
        const col = cols[(i + round) % cols.length]
        queues[stationIdx.get(col.id)!].push(p)
      })
    }
  }

  const rowConflicts = (row: number, pid: string): boolean => {
    if (busy[row].has(pid)) return true
    // adjacency: neighboring rows in the timeline (break rows are all-null,
    // so a break between rows naturally separates them)
    if (row > 0 && busy[row - 1].has(pid)) return true
    if (row + 1 < nRows && busy[row + 1].has(pid)) return true
    return false
  }

  // Fill row by row; per cell take the first eligible project in the queue.
  for (let row = 0; row < nRows; row++) {
    if (slots[row].isBreak) continue
    for (let col = 0; col < nCols; col++) {
      const q = queues[col]
      const k = q.findIndex((p) => !rowConflicts(row, p.id))
      if (k === -1) continue
      const p = q.splice(k, 1)[0]
      assignments[row][col] = p.id
      busy[row].add(p.id)
    }
  }

  // Second pass: try to place any leftovers into remaining blank cells.
  for (let col = 0; col < nCols; col++) {
    const q = queues[col]
    for (let row = 0; row < nRows && q.length; row++) {
      if (slots[row].isBreak || assignments[row][col]) continue
      const k = q.findIndex((p) => !rowConflicts(row, p.id))
      if (k === -1) continue
      const p = q.splice(k, 1)[0]
      assignments[row][col] = p.id
      busy[row].add(p.id)
    }
  }

  for (const track of tracks) {
    const leftover = stations
      .flatMap((s, i) => (s.trackId === track.id ? queues[i] : []))
      .map((p) => p.id)
    if (leftover.length) unplaced[track.id] = [...new Set(leftover)]
  }

  return { slots, assignments, unplaced }
}

/** Find rule violations in a (possibly hand-edited) schedule. Returns "row:col" keys. */
export function findConflicts(schedule: Schedule): Set<string> {
  const bad = new Set<string>()
  const { assignments } = schedule
  for (let row = 0; row < assignments.length; row++) {
    for (let col = 0; col < assignments[row].length; col++) {
      const pid = assignments[row][col]
      if (!pid) continue
      for (let c2 = 0; c2 < assignments[row].length; c2++) {
        if (c2 !== col && assignments[row][c2] === pid) bad.add(`${row}:${col}`)
      }
      for (const r2 of [row - 1, row + 1]) {
        if (r2 < 0 || r2 >= assignments.length) continue
        for (let c2 = 0; c2 < assignments[r2].length; c2++) {
          if (assignments[r2][c2] === pid) bad.add(`${row}:${col}`)
        }
      }
    }
  }
  return bad
}
