# Judging Scheduler

A hackathon judging schedule builder modeled on the Hack the 6ix judging spreadsheets: upload
Devpost exports, configure rooms / stations / tracks / timing, auto-generate a conflict-free
schedule, then export a public schedule, an internal schedule, and per-station judge scoresheets
as a single editable `.xlsx`.

[Try it live](https://judging-scheduler.vercel.app)

Everything runs in the browser — no backend, no accounts. State autosaves to `localStorage`,
and you can save/load a project `.json` to move between machines.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # static build in dist/ — host anywhere (Vercel, Netlify, GitHub Pages)
npm run preview  # serve the built dist/ locally, to check the build before deploying
```

## Deploy (Vercel)

Import the repo at [vercel.com/new](https://vercel.com/new). `vercel.json` pins the settings, so
the defaults Vercel proposes should already be correct:

| Setting          | Value           |
| ---------------- | --------------- |
| Framework preset | Vite            |
| Install command  | `npm install`   |
| Build command    | `npm run build` |
| Output directory | `dist`          |

No environment variables, no serverless functions — it's a fully static client-side app, so the
free tier is enough. Pushes to `main` deploy to production; other branches get preview URLs.

## Workflow

1. **Projects** — upload the two Devpost exports:
   - *Generic* export (one row per project: `Project Title`, `Submission Url`, `Project Status`, …)
   - *Category* export (one row per `Opt-In Prize` × project) — powers sponsor/track pools

   Only projects whose status starts with “Submitted” are scheduled; drafts are ignored.
   A “Load sample data” button lets you try the flow without files.

2. **Setup**
   - **Timing**: start, end, slot length, number + length of breaks (spread evenly).
   - **Rooms**: add/rename/remove.
   - **Tracks**: a *general* track judges every submitted project split across its stations;
     a *prize* track judges only the projects that opted into that prize. Per track: online vs
     in-person, and how many times each project is judged (default 1 — extra judgings land on
     different stations of the track).
   - **Stations**: per station: name, room, judges (any number — each judge gets a notes column
     on the scoresheet). Capacity pills warn when a track needs more slots than it has.

3. **Schedule** — generate, then edit any cell via its dropdown. Hard rules, enforced by the
   generator and highlighted red if a manual edit breaks them:
   - a project is never in two places in the same time slot
   - a project is never in back-to-back slots (a break in between is fine)

   Toggle between the internal view (judges, tracks) and the public preview.

4. **Scoresheets** — one per station: time, project, Devpost link, `Seen?`, a notes column per
   judge (notes only — no numeric scores), plus 1st/2nd/3rd place cells. Anything typed in the
   app is included in the export; judges can also fill in the exported sheet directly.

5. **Export** — public schedule, internal schedule, all scoresheets, or everything in one
   workbook. Plain `.xlsx`: upload to Google Sheets or open in Excel and keep editing.

## Tests

Engine test (parser + scheduler + export) against Devpost-format files:

```sh
npx tsx test/engine.test.ts <generic.xlsx> <category.xlsx>
```
