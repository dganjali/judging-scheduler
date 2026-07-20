import type { TabProps } from '../App'
import type { AppState, Station, Track } from '../types'
import { uid } from '../types'
import { buildSlots, trackPool } from '../schedule'

export default function SetupTab({ state, setState }: TabProps) {
  /** Structural changes invalidate the generated schedule. */
  const structural = (fn: (s: AppState) => Partial<AppState>) =>
    setState((s) => ({ ...s, ...fn(s), schedule: null, sheets: {} }))
  const cosmetic = (fn: (s: AppState) => Partial<AppState>) => setState((s) => ({ ...s, ...fn(s) }))

  const slots = buildSlots(state.timing)
  const judgingSlots = slots.filter((s) => !s.isBreak).length

  const submittedPrizes = new Map<string, number>()
  for (const p of state.projects) {
    if (!p.submitted) continue
    for (const prize of p.optInPrizes)
      submittedPrizes.set(prize, (submittedPrizes.get(prize) ?? 0) + 1)
  }
  const usedPrizes = new Set(state.tracks.map((t) => t.prize).filter(Boolean) as string[])
  const availablePrizes = [...submittedPrizes.keys()].filter((p) => !usedPrizes.has(p))

  function addTrack(prize: string | null) {
    structural((s) => {
      const name = prize ? prize.split(':')[0].trim() || prize : `Track ${s.tracks.length + 1}`
      const track: Track = { id: uid(), name, prize, online: false, timesJudged: 1 }
      const station: Station = {
        id: uid(),
        name: prize ? name : `${name} 1`,
        trackId: track.id,
        roomId: s.rooms[0]?.id ?? null,
        judges: [],
      }
      return { tracks: [...s.tracks, track], stations: [...s.stations, station] }
    })
  }

  function addStation(track: Track) {
    structural((s) => {
      const siblings = s.stations.filter((st) => st.trackId === track.id)
      return {
        stations: [
          ...s.stations,
          {
            id: uid(),
            name: `${track.name} ${siblings.length + 1}`,
            trackId: track.id,
            roomId: s.rooms[0]?.id ?? null,
            judges: [],
          },
        ],
      }
    })
  }

  return (
    <div className="setup">
      <section className="card">
        <h2>Timing</h2>
        <div className="row wrap gap">
          <label>
            Start
            <input
              type="time"
              value={state.timing.startTime}
              onChange={(e) =>
                structural((s) => ({ timing: { ...s.timing, startTime: e.target.value } }))
              }
            />
          </label>
          <label>
            End
            <input
              type="time"
              value={state.timing.endTime}
              onChange={(e) =>
                structural((s) => ({ timing: { ...s.timing, endTime: e.target.value } }))
              }
            />
          </label>
          <label>
            Slot length (min)
            <input
              type="number"
              min={1}
              value={state.timing.slotMinutes}
              onChange={(e) =>
                structural((s) => ({ timing: { ...s.timing, slotMinutes: +e.target.value } }))
              }
            />
          </label>
          <label>
            # Breaks
            <input
              type="number"
              min={0}
              value={state.timing.breakCount}
              onChange={(e) =>
                structural((s) => ({ timing: { ...s.timing, breakCount: +e.target.value } }))
              }
            />
          </label>
          <label>
            Break length (min)
            <input
              type="number"
              min={0}
              value={state.timing.breakMinutes}
              onChange={(e) =>
                structural((s) => ({ timing: { ...s.timing, breakMinutes: +e.target.value } }))
              }
            />
          </label>
        </div>
        <p className="hint">
          {judgingSlots} judging slots per station
          {state.timing.breakCount > 0 && `, breaks spread evenly between them`}.
        </p>
      </section>

      <section className="card">
        <h2>Rooms</h2>
        {state.rooms.map((room) => (
          <div className="row gap" key={room.id}>
            <input
              value={room.name}
              onChange={(e) =>
                cosmetic((s) => ({
                  rooms: s.rooms.map((r) => (r.id === room.id ? { ...r, name: e.target.value } : r)),
                }))
              }
            />
            <span className="pill">
              {state.stations.filter((st) => st.roomId === room.id).length} stations
            </span>
            <button
              className="icon-btn"
              title="Remove room"
              onClick={() =>
                cosmetic((s) => ({
                  rooms: s.rooms.filter((r) => r.id !== room.id),
                  stations: s.stations.map((st) =>
                    st.roomId === room.id ? { ...st, roomId: null } : st,
                  ),
                }))
              }
            >
              ✕
            </button>
          </div>
        ))}
        <button
          className="secondary"
          onClick={() =>
            cosmetic((s) => ({
              rooms: [...s.rooms, { id: uid(), name: `Room ${String.fromCharCode(65 + s.rooms.length)}` }],
            }))
          }
        >
          + Add room
        </button>
      </section>

      <section className="card wide">
        <div className="row spread">
          <h2>Tracks &amp; stations</h2>
          <div className="row gap">
            <button className="secondary" onClick={() => addTrack(null)}>
              + General track
            </button>
            {availablePrizes.length > 0 && (
              <select
                value=""
                onChange={(e) => e.target.value && addTrack(e.target.value)}
              >
                <option value="">+ Track from opt-in prize…</option>
                {availablePrizes.map((p) => (
                  <option key={p} value={p}>
                    {p} ({submittedPrizes.get(p)})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <p className="hint">
          A <b>general</b> track judges every submitted project, split across its stations. A{' '}
          <b>prize</b> track judges only projects that opted into that prize. Each station is one
          judging table with its own judges; a project judged “2×” is seen at two different stations
          of the track.
        </p>

        {state.tracks.map((track) => {
          const pool = trackPool(track, state.projects)
          const cols = state.stations.filter((st) => st.trackId === track.id)
          const capacity = judgingSlots * cols.length
          const demand = pool.length * Math.max(1, track.timesJudged)
          return (
            <div className="track" key={track.id}>
              <div className="row wrap gap track-head">
                <input
                  className="track-name"
                  value={track.name}
                  onChange={(e) =>
                    cosmetic((s) => ({
                      tracks: s.tracks.map((t) =>
                        t.id === track.id ? { ...t, name: e.target.value } : t,
                      ),
                    }))
                  }
                />
                <span className="pill">{track.prize ? `Prize: ${track.prize}` : 'All submitted projects'}</span>
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={track.online}
                    onChange={(e) =>
                      cosmetic((s) => ({
                        tracks: s.tracks.map((t) =>
                          t.id === track.id ? { ...t, online: e.target.checked } : t,
                        ),
                      }))
                    }
                  />
                  Online
                </label>
                <label className="inline">
                  Judged
                  <input
                    className="tiny"
                    type="number"
                    min={1}
                    max={9}
                    value={track.timesJudged}
                    onChange={(e) =>
                      structural((s) => ({
                        tracks: s.tracks.map((t) =>
                          t.id === track.id ? { ...t, timesJudged: Math.max(1, +e.target.value) } : t,
                        ),
                      }))
                    }
                  />
                  ×
                </label>
                <span className={demand > capacity ? 'pill bad' : 'pill ok'}>
                  {demand} needed / {capacity} slots
                </span>
                <button
                  className="icon-btn"
                  title="Remove track and its stations"
                  onClick={() =>
                    structural((s) => ({
                      tracks: s.tracks.filter((t) => t.id !== track.id),
                      stations: s.stations.filter((st) => st.trackId !== track.id),
                    }))
                  }
                >
                  ✕
                </button>
              </div>

              <table className="stations">
                <thead>
                  <tr>
                    <th>Station</th>
                    <th>{track.online ? 'Room (online)' : 'Room'}</th>
                    <th>Judges (comma-separated — one notes column each)</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {cols.map((st) => (
                    <tr key={st.id}>
                      <td>
                        <input
                          value={st.name}
                          onChange={(e) =>
                            cosmetic((s) => ({
                              stations: s.stations.map((x) =>
                                x.id === st.id ? { ...x, name: e.target.value } : x,
                              ),
                            }))
                          }
                        />
                      </td>
                      <td>
                        {track.online ? (
                          <span className="pill">ONLINE</span>
                        ) : (
                          <select
                            value={st.roomId ?? ''}
                            onChange={(e) =>
                              cosmetic((s) => ({
                                stations: s.stations.map((x) =>
                                  x.id === st.id ? { ...x, roomId: e.target.value || null } : x,
                                ),
                              }))
                            }
                          >
                            <option value="">— no room —</option>
                            {state.rooms.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td>
                        <input
                          className="judges"
                          placeholder="e.g. Alice, Bob"
                          value={st.judges.join(', ')}
                          onChange={(e) =>
                            cosmetic((s) => ({
                              stations: s.stations.map((x) =>
                                x.id === st.id
                                  ? { ...x, judges: e.target.value.split(',').map((j) => j.trimStart()) }
                                  : x,
                              ),
                            }))
                          }
                        />
                        <span className="pill">{st.judges.filter((j) => j.trim()).length || 1} judges</span>
                      </td>
                      <td>
                        <button
                          className="icon-btn"
                          title="Remove station"
                          onClick={() =>
                            structural((s) => ({
                              stations: s.stations.filter((x) => x.id !== st.id),
                            }))
                          }
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="secondary" onClick={() => addStation(track)}>
                + Add station to {track.name}
              </button>
            </div>
          )
        })}
      </section>
    </div>
  )
}
