# daniel-os

Daniel's personal life-operating dashboard: the single source of truth for projects, tasks, research status, and session notes across AI chats.

Truth lives in plain markdown. The dashboard is a view compiled on top. No backend, database, or framework.

## Layout

```
AGENTS.md                 instructions for any AI agent
memory/about.md           who Daniel is, and preferences
memory/projects.md        index of active projects
memory/projects/<slug>/   status, tasks, decisions, research, sessions
memory/tasks.md           open tasks
memory/decisions.md       decision log
memory/inbox.example.md   local inbox format (placeholders only)
memory/inbox.local.md     gitignored; real mail, if you keep it locally
scripts/build.py          markdown → data.js (Python, no dependencies)
data.js                   generated snapshot the page reads
dashboard.html            the dashboard (inline CSS and JS)
index.html                opens the dashboard
```

Each project folder has `status.md`, `tasks.md`, `decisions.md`, `research.md`, and `sessions.md`.

## Use it

Open `dashboard.html` in a browser, or open the site root (`index.html` sends you there). `data.js` has to sit next to the page. The default language is Hebrew, with an EN toggle. The page opens on **הבית**. The ticker strip is project and task counts. Market figures live in the heatmap and come from the build.

Views:

- **Home (הבית)** — quant cockpit: market heatmap, research pipeline, local inbox
- **Today** — top-priority tasks, stalled projects, next actions
- **Board** — tasks in columns by status
- **Projects** — stage, where we left off, next stages, research status

## Local inbox

`memory/inbox.example.md` is the format, with placeholders only. Copy it to `memory/inbox.local.md`, or save the JSON shape as `local-inbox.json`. Both paths are gitignored.

A local `python3 scripts/build.py` reads `memory/inbox.local.md` into `data.js` so you can open the page on your machine. Do not commit that `data.js` if it contains mail.

GitHub Pages sets `DANIEL_OS_PUBLIC_BUILD=1`, so the deployed page always has an empty inbox. On the live site, **טען קובץ מקומי (JSON/MD)** reads a file in the browser and does not upload it.

## Market quotes

`scripts/build.py` fetches public quotes while it compiles `data.js`. A quote that fails to load is stored as null and shown as —. The Pages workflow also rebuilds on weekday crons so the live heatmap is not frozen to the last push.

## Edit, then build

Change the markdown, then compile:

```bash
python3 scripts/build.py
```

Commit the markdown and `data.js` together. The page does not read the markdown itself.

On every push to `main`, `.github/workflows/pages.yml` runs that script and deploys the page with GitHub Pages from the Actions workflow.

GitHub Pages for a **private** repository needs a paid plan (GitHub Pro, Team, or Enterprise). On a free plan the workflow is in the repo, but the deploy step is rejected. A public repo can use Pages on the free plan.

## Agents

Read `AGENTS.md` before writing anything back. Append session summaries, update status and tasks, and log decisions with a date, the decision, and why. Keep files small. No secrets.
