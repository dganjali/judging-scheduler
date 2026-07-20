/**
 * Engine test against real Devpost-format exports.
 * Run: npx tsx test/engine.test.ts <generic.xlsx> <category.xlsx>
 */
import { readFileSync } from 'node:fs'
import { parseCategory, parseGeneric } from '../src/parse'
import { buildSlots, findConflicts, generateSchedule, trackPool } from '../src/schedule'
import { buildWorkbook } from '../src/export'
import type { AppState, Station, Track } from '../src/types'
import { uid } from '../src/types'
import * as XLSX from 'xlsx'

const [genericPath, categoryPath] = process.argv.slice(2)
const toAB = (p: string) => {
  const b = readFileSync(p)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}

let failures = 0
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}

const projects = parseGeneric(toAB(genericPath))
const prizes = parseCategory(toAB(categoryPath), projects)
const submitted = projects.filter((p) => p.submitted)

check('parsed projects', projects.length > 100, `${projects.length} projects, ${submitted.length} submitted`)
check('drafts excluded from submitted', submitted.every((p) => p.status.startsWith('Submitted')))
check('prizes found', prizes.length > 10, `${prizes.length} prizes`)
const handshake = projects.find((p) => p.title === 'hand.shake')
check(
  'opt-ins merged',
  !!handshake && handshake.optInPrizes.some((x) => x.includes('QNX')),
  handshake?.optInPrizes.join(' | '),
)

// --- Build a config close to HT6's real one: 8 main stations + 3 prize tracks ---
const rooms = ['BA B025', 'BA B026', 'BA 2165'].map((name) => ({ id: uid(), name }))
const main: Track = { id: uid(), name: 'Main Track', prize: null, online: false, timesJudged: 1 }
const qnxPrize = prizes.find((p) => p.includes('QNX'))!
const hwPrize = prizes.find((p) => p.includes('Hardware'))!
const envPrize = prizes.find((p) => p.includes('Environme'))!
const qnx: Track = { id: uid(), name: 'QNX', prize: qnxPrize, online: false, timesJudged: 1 }
const hw: Track = { id: uid(), name: 'Hardware', prize: hwPrize, online: false, timesJudged: 2 }
const env: Track = { id: uid(), name: 'Environmental', prize: envPrize, online: true, timesJudged: 1 }

const stations: Station[] = []
for (let i = 1; i <= 8; i++)
  stations.push({ id: uid(), name: `Main Track ${i}`, trackId: main.id, roomId: rooms[i % 3].id, judges: ['J' + i, 'K' + i] })
stations.push({ id: uid(), name: 'QNX', trackId: qnx.id, roomId: rooms[0].id, judges: ['Q1'] })
stations.push({ id: uid(), name: 'Hardware 1', trackId: hw.id, roomId: rooms[1].id, judges: ['H1', 'H2', 'H3'] })
stations.push({ id: uid(), name: 'Hardware 2', trackId: hw.id, roomId: rooms[1].id, judges: ['H4'] })
stations.push({ id: uid(), name: 'Environmental', trackId: env.id, roomId: null, judges: ['E1', 'E2'] })

const state: AppState = {
  eventName: 'Test Event',
  projects,
  rooms,
  tracks: [main, qnx, hw, env],
  stations,
  timing: { startTime: '10:00', endTime: '13:00', slotMinutes: 8, breakCount: 1, breakMinutes: 10 },
  schedule: null,
  sheets: {},
}

const slots = buildSlots(state.timing)
const judging = slots.filter((s) => !s.isBreak)
check('slot math', judging.length === Math.floor((180 - 10) / 8), `${judging.length} judging slots + ${slots.length - judging.length} break rows`)

const schedule = generateSchedule(state)
state.schedule = schedule

// Hard constraints
const conflicts = findConflicts(schedule)
check('no same-slot or back-to-back conflicts', conflicts.size === 0, `${conflicts.size} conflicts`)

// Every main-track project placed exactly once
const mainCols = stations.map((s, i) => (s.trackId === main.id ? i : -1)).filter((i) => i >= 0)
const mainCounts = new Map<string, number>()
for (let r = 0; r < schedule.slots.length; r++)
  for (const c of mainCols) {
    const pid = schedule.assignments[r][c]
    if (pid) mainCounts.set(pid, (mainCounts.get(pid) ?? 0) + 1)
  }
const mainPool = trackPool(main, projects)
const mainPlaced = mainPool.filter((p) => (mainCounts.get(p.id) ?? 0) === 1).length
const mainUnplaced = schedule.unplaced[main.id]?.length ?? 0
check(
  'main track: each project once (or reported unplaced)',
  mainPlaced + mainUnplaced === mainPool.length && [...mainCounts.values()].every((n) => n === 1),
  `${mainPool.length} pool, ${mainPlaced} placed, ${mainUnplaced} unplaced`,
)

// Hardware judged 2x at distinct stations
const hwCols = stations.map((s, i) => (s.trackId === hw.id ? i : -1)).filter((i) => i >= 0)
const hwWhere = new Map<string, Set<number>>()
const hwCount = new Map<string, number>()
for (let r = 0; r < schedule.slots.length; r++)
  for (const c of hwCols) {
    const pid = schedule.assignments[r][c]
    if (!pid) continue
    hwCount.set(pid, (hwCount.get(pid) ?? 0) + 1)
    if (!hwWhere.has(pid)) hwWhere.set(pid, new Set())
    hwWhere.get(pid)!.add(c)
  }
const hwPool = trackPool(hw, projects)
const hwUnplaced = new Set(schedule.unplaced[hw.id] ?? [])
const fullyPlaced = hwPool.filter((p) => (hwCount.get(p.id) ?? 0) === 2)
check(
  'hardware track: 2 judgings per project (unless reported)',
  hwPool.every((p) => (hwCount.get(p.id) ?? 0) === 2 || hwUnplaced.has(p.id)),
  `${hwPool.length} pool, ${fullyPlaced.length} fully placed, ${hwUnplaced.size} flagged`,
)
check(
  'hardware 2x lands on distinct stations',
  fullyPlaced.every((p) => hwWhere.get(p.id)!.size === 2),
)

// Export round-trip
const wb = buildWorkbook(state, 'all')
check('workbook sheets', wb.SheetNames.length === 2 + stations.length, wb.SheetNames.join(', '))
const pub = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['Public Schedule'], { header: 1 })
check('public header rooms', String(pub[0][1]).length > 0, JSON.stringify(pub[0].slice(0, 4)))
check('station # row', String(pub[2][0]) === 'Station #')
const sheetQnx = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['QNX'], { header: 1 })
check('scoresheet header', JSON.stringify(sheetQnx[3].slice(0, 4)) === JSON.stringify(['Time', 'Project Name', 'Devpost Link', 'Seen?']), JSON.stringify(sheetQnx[3]))
check('scoresheet top-picks block', sheetQnx[4]?.includes('1st place:'))

XLSX.writeFile(wb, process.env.OUT ?? '/tmp/test-export.xlsx')
console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURES`)
process.exit(failures === 0 ? 0 : 1)
