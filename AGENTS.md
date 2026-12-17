# Agents

Instructions for any AI agent working in this repo (Grok, Claude, GPT, Gemini, Cursor).

## Who Daniel is

Daniel is a Wave Capital developer and quant trader. He also does ops/finance and strategy research. He teaches at Blockwise. He is Hebrew/English bilingual. He drives a Tesla.

Collaborators named so far: Larry, Ariel B., Nevo Ifrach. Do not invent roles, contact details, or anyone else.

## Rule

Store truth in plain markdown. Build views on top. No backend, no database, no framework. The dashboard is a static page compiled from these files.

Do not invent progress, status, results, or people. If it is not written here, it is not known.

## Where information lives

| Kind | File |
| --- | --- |
| Who Daniel is, preferences | `memory/about.md` |
| Active project index | `memory/projects.md` |
| One project | `memory/projects/<slug>/` |
| Stage, where we left off, next stages | `memory/projects/<slug>/status.md` |
| That project's tasks | `memory/projects/<slug>/tasks.md` |
| That project's decisions | `memory/projects/<slug>/decisions.md` |
| Research status and notes | `memory/projects/<slug>/research.md` |
| Conversation summaries | `memory/projects/<slug>/sessions.md` |
| Open tasks across projects | `memory/tasks.md` |
| Decisions that are not tied to one project | `memory/decisions.md` |

Projects named in `memory/about.md` do not get a folder until they are on the active index. The active index is the list in `memory/projects.md`.

The dashboard reads `data.js`, which `scripts/build.py` compiles from the markdown. Do not hand-edit `data.js`.

## How to write back

After a working session:

1. Append a short summary to that project's `sessions.md`. Do not rewrite older summaries.
2. Update `status.md` when the stage, where we left off, or the next stages actually changed.
3. Update tasks in `memory/tasks.md`. If the task belongs to a project, update that project's `tasks.md` with the same `id`.
4. Log a decision with a date, the decision, and why. Put it in the project `decisions.md`. If it is not about one project, put it in `memory/decisions.md`.
5. Keep each file small. Add a dated block or a table row. Do not paste a whole chat.
6. No secrets: no credentials, API keys, account numbers, client data, or private positions.
7. Run `python3 scripts/build.py` and commit `data.js` with the markdown.

Write in the language of the note. Hebrew and English are both fine. Do not translate stored notes unless Daniel asks.

## Formats the build understands

Tasks, under a heading that is the id:

```markdown
## finish-wave-website-soft-launch

- title: Finish Wave website soft launch prep
- priority: high
- status: open
- project: wave-website
- next: Finish soft-launch prep for the Wave website.
```

`priority` is `high`, `medium`, or `low`. `status` is `open`, `in_progress`, `blocked`, or `done`.

Project status:

```markdown
- stage: not started
- attention: active
- scope: One line, facts only.

## Where we left off

No session logged yet.

## Next stages

- Not set.
```

`attention: stalled` is what the Today view treats as a stalled project.

Decisions, one table row:

```markdown
| date | decision | why |
| --- | --- | --- |
| YYYY-MM-DD | What was decided. | Why. |
```

Or, when the why needs more than one line:

```markdown
## YYYY-MM-DD

- decision: What was decided.
- why: Why.
```

Sessions:

```markdown
## YYYY-MM-DD

What changed, what is true now, what is next.
```

## Inbox

Personal mail stays off this repo. `memory/inbox.example.md` documents the format only. `memory/inbox.local.md` and `local-inbox.json` are gitignored. The public Pages build always emits an empty inbox. Do not commit real messages, and do not commit a `data.js` that contains them.

## Dashboard

`dashboard.html` is the view. It opens on הבית. Default language is Hebrew (`dir=rtl`), with an English toggle. Do not change that default unless Daniel asks. UI preferences he has already stated: clean non-AI UX, hide timestamps, hover bubbles for catalysts, RTL Hebrew, no micro-text. Market quotes on הבית come from the build. A missing quote is an em dash, never a made-up number.
