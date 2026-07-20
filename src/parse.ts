import * as XLSX from 'xlsx'
import type { Project } from './types'

function readRows(data: ArrayBuffer): Record<string, unknown>[] {
  const wb = XLSX.read(data, { type: 'array' })
  // Use the first sheet that has a recognizable Devpost header.
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name], { defval: '' })
    if (rows.length && ('Project Title' in rows[0] || 'Opt-In Prize' in rows[0])) return rows
  }
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: '' })
  return rows
}

const str = (v: unknown) => (v == null ? '' : String(v).trim())

export function slugify(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled'
}

export function isSubmitted(status: string): boolean {
  return status.toLowerCase().startsWith('submitted')
}

/** Parse the Devpost "generic" export: one row per project. */
export function parseGeneric(data: ArrayBuffer): Project[] {
  const rows = readRows(data)
  const projects: Project[] = []
  const seen = new Set<string>()
  for (const r of rows) {
    const title = str(r['Project Title'])
    if (!title) continue
    const id = slugify(title)
    if (seen.has(id)) continue
    seen.add(id)
    const status = str(r['Project Status'])
    projects.push({
      id,
      title,
      url: str(r['Submission Url']),
      status,
      submitted: isSubmitted(status),
      builtWith: str(r['Built With']),
      submitter: str(r['Submitter First Name']),
      optInPrizes: [],
    })
  }
  return projects
}

/**
 * Parse the Devpost "category" (opt-in prize) export: one row per (prize, project).
 * Merges prize opt-ins into the given project list; returns the unique prize names found.
 */
export function parseCategory(data: ArrayBuffer, projects: Project[]): string[] {
  const rows = readRows(data)
  const byId = new Map(projects.map((p) => [p.id, p]))
  const prizes = new Set<string>()
  for (const r of rows) {
    const prize = str(r['Opt-In Prize'])
    const title = str(r['Project Title'])
    if (!prize || !title) continue
    prizes.add(prize)
    const p = byId.get(slugify(title))
    if (p && !p.optInPrizes.includes(prize)) p.optInPrizes.push(prize)
  }
  return [...prizes].sort((a, b) => a.localeCompare(b))
}
