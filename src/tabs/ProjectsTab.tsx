import { useRef, useState } from 'react'
import type { TabProps } from '../App'
import { parseCategory, parseGeneric } from '../parse'
import { sampleProjects, samplePrizes } from '../sample'

export default function ProjectsTab({ state, setState }: TabProps) {
  const genericRef = useRef<HTMLInputElement>(null)
  const categoryRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')

  async function onGeneric(file: File) {
    try {
      const projects = parseGeneric(await file.arrayBuffer())
      if (!projects.length) throw new Error('No rows with a "Project Title" column found.')
      setState((s) => ({ ...s, projects, schedule: null, sheets: {} }))
      setError('')
    } catch (e) {
      setError(`Could not read generic export: ${e instanceof Error ? e.message : e}`)
    }
  }

  async function onCategory(file: File) {
    try {
      if (!state.projects.length) throw new Error('Upload the generic export first.')
      const buf = await file.arrayBuffer()
      setState((s) => {
        const projects = s.projects.map((p) => ({ ...p, optInPrizes: [] as string[] }))
        const prizes = parseCategory(buf, projects)
        if (!prizes.length) setError('No "Opt-In Prize" rows found in that file.')
        else setError('')
        return { ...s, projects, schedule: null }
      })
    } catch (e) {
      setError(`Could not read category export: ${e instanceof Error ? e.message : e}`)
    }
  }

  const prizes = new Map<string, number>()
  for (const p of state.projects) {
    if (!p.submitted) continue
    for (const prize of p.optInPrizes) prizes.set(prize, (prizes.get(prize) ?? 0) + 1)
  }

  const shown = state.projects.filter(
    (p) => !filter || p.title.toLowerCase().includes(filter.toLowerCase()),
  )
  const submitted = state.projects.filter((p) => p.submitted)

  return (
    <div className="grid2">
      <section className="card">
        <h2>Upload Devpost exports</h2>
        <p className="hint">
          Export both files from Devpost → Manage hackathon → Metrics. Only projects with status
          “Submitted” are scheduled; drafts are ignored.
        </p>

        <div className="upload-row">
          <div>
            <h3>1 · Generic export</h3>
            <p className="hint">One row per project (Project Title, Submission Url, Project Status…)</p>
            <input
              ref={genericRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => e.target.files?.[0] && onGeneric(e.target.files[0])}
            />
          </div>
          <div>
            <h3>2 · Category export (opt-in prizes)</h3>
            <p className="hint">One row per (Opt-In Prize, project) — powers sponsor/track pools</p>
            <input
              ref={categoryRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => e.target.files?.[0] && onCategory(e.target.files[0])}
            />
          </div>
        </div>

        {error && <p className="error">{error}</p>}

        <div className="row gap">
          <button
            className="secondary"
            onClick={() => {
              setState((s) => ({ ...s, projects: sampleProjects(), schedule: null, sheets: {} }))
              setError('')
            }}
          >
            Load sample data
          </button>
          {state.projects.length > 0 && (
            <button
              className="secondary danger"
              onClick={() => setState((s) => ({ ...s, projects: [], schedule: null, sheets: {} }))}
            >
              Clear projects
            </button>
          )}
        </div>
        {state.projects.length === 0 && (
          <p className="hint">
            Sample data mimics a Devpost export ({samplePrizes.length} opt-in prizes) so you can try
            the whole flow without files.
          </p>
        )}

        {prizes.size > 0 && (
          <>
            <h3>Opt-in prizes found ({prizes.size})</h3>
            <ul className="prize-list">
              {[...prizes.entries()].map(([name, n]) => (
                <li key={name}>
                  <span>{name}</span>
                  <span className="pill">{n} projects</span>
                </li>
              ))}
            </ul>
            <p className="hint">Turn any of these into judged tracks in the Setup tab.</p>
          </>
        )}
      </section>

      <section className="card">
        <h2>
          Projects{' '}
          {state.projects.length > 0 && (
            <span className="pill">
              {submitted.length} submitted / {state.projects.length} total
            </span>
          )}
        </h2>
        <input
          placeholder="Filter…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <div className="scroll-y">
          <table>
            <thead>
              <tr>
                <th>Project</th>
                <th>Status</th>
                <th>Opt-in prizes</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className={p.submitted ? '' : 'muted'}>
                  <td>
                    {p.url ? (
                      <a href={p.url} target="_blank" rel="noreferrer">
                        {p.title}
                      </a>
                    ) : (
                      p.title
                    )}
                  </td>
                  <td>{p.submitted ? 'Submitted' : p.status || '—'}</td>
                  <td className="small">{p.optInPrizes.join(' · ')}</td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={3} className="muted">
                    No projects yet — upload the generic export or load sample data.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
