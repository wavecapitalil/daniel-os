#!/usr/bin/env python3
"""Compile memory/*.md into data.js. No third-party packages.

Run from anywhere:

    python3 scripts/build.py

The dashboard loads data.js with a script tag, so the generated file has to
sit next to dashboard.html. Re-run this after editing markdown, then commit
data.js with the markdown change.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MEMORY = ROOT / "memory"
PROJECTS = MEMORY / "projects"
OUT = ROOT / "data.js"

REQUIRED = ("status.md", "tasks.md", "decisions.md", "research.md", "sessions.md")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def strip_comments(text: str) -> str:
    return re.sub(r"<!--.*?-->", "", text, flags=re.S)


def read(path: Path) -> str:
    if not path.is_file():
        sys.exit(f"missing {path.relative_to(ROOT)}")
    return path.read_text(encoding="utf-8")


def sections(text: str) -> tuple[str, dict[str, str]]:
    text = strip_comments(text).replace("\r\n", "\n")
    parts = re.split(r"(?m)^## ", text)
    found: dict[str, str] = {}
    for part in parts[1:]:
        lines = part.split("\n", 1)
        title = lines[0].strip()
        body = lines[1].strip() if len(lines) > 1 else ""
        found[title] = body
    return parts[0], found


def kv_lines(block: str) -> dict[str, str]:
    found: dict[str, str] = {}
    for line in block.splitlines():
        match = re.match(r"^-\s+([A-Za-z0-9_-]+):\s*(.*)$", line.strip())
        if match:
            found[match.group(1)] = match.group(2).strip()
    return found


def bullets(block: str) -> list[str]:
    items = []
    for line in block.splitlines():
        match = re.match(r"^-\s+(.*)$", line.strip())
        if match:
            items.append(match.group(1).strip())
    return items


def paragraph(block: str) -> str:
    lines = [line.strip() for line in block.splitlines() if line.strip()]
    kept = [line for line in lines if not line.startswith("- ")]
    if kept:
        return "\n".join(kept).strip()
    return ""


def table_rows(text: str) -> list[list[str]]:
    rows = []
    for line in strip_comments(text).splitlines():
        if not line.startswith("|"):
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if not cells:
            continue
        if re.fullmatch(r":?-{3,}:?", cells[0]):
            continue
        if cells[0].lower() in {"slug", "date", "id"}:
            continue
        rows.append(cells)
    return rows


def parse_about(text: str) -> dict:
    _, body = sections(text)
    projects = bullets(body.get("Projects", ""))
    collaborators = bullets(body.get("Collaborators", ""))
    preferences = bullets(body.get("Preferences", ""))
    return {
        "occupation": paragraph(body.get("Occupation", "")),
        "languages": paragraph(body.get("Languages", "")),
        "projects": projects,
        "collaborators": collaborators,
        "preferences": preferences,
        "other": paragraph(body.get("Other", "")),
    }


def parse_tasks(text: str) -> list[dict]:
    _, body = sections(text)
    tasks = []
    for task_id, block in body.items():
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", task_id):
            continue
        fields = kv_lines(block)
        if "title" not in fields:
            continue
        tasks.append(
            {
                "id": task_id,
                "title": fields.get("title", ""),
                "priority": fields.get("priority", "medium"),
                "status": fields.get("status", "open"),
                "project": fields.get("project", ""),
                "next": fields.get("next", ""),
            }
        )
    return tasks


def parse_decisions(text: str) -> list[dict]:
    decisions = []
    for cells in table_rows(text):
        if len(cells) < 3 or not DATE.match(cells[0]):
            continue
        decisions.append({"date": cells[0], "decision": cells[1], "why": cells[2]})
    _, body = sections(text)
    for heading, block in body.items():
        if not DATE.match(heading):
            continue
        fields = kv_lines(block)
        if not fields.get("decision"):
            continue
        decisions.append(
            {
                "date": heading,
                "decision": fields.get("decision", ""),
                "why": fields.get("why", ""),
            }
        )
    return decisions


def parse_sessions(text: str) -> list[dict]:
    _, body = sections(text)
    sessions = []
    for heading, block in body.items():
        if not DATE.match(heading):
            continue
        summary = paragraph(block) or block.strip()
        if summary:
            sessions.append({"date": heading, "summary": summary})
    return sessions


def parse_status(text: str) -> dict:
    preamble, body = sections(text)
    fields = kv_lines(preamble)
    left = paragraph(body.get("Where we left off", ""))
    nxt = bullets(body.get("Next stages", ""))
    return {
        "stage": fields.get("stage", ""),
        "attention": fields.get("attention", ""),
        "scope": fields.get("scope", ""),
        "leftOff": left,
        "nextStages": nxt,
    }


def parse_research(text: str) -> dict:
    preamble, body = sections(text)
    fields = kv_lines(preamble)
    focus = paragraph(body.get("Focus", ""))
    notes = paragraph(body.get("Notes", ""))
    return {
        "researchStatus": fields.get("status", ""),
        "researchFocus": focus,
        "researchNotes": notes,
    }


def parse_project_index(text: str) -> list[dict]:
    indexed = []
    for cells in table_rows(text):
        if len(cells) < 3:
            sys.exit("memory/projects.md rows need slug, name, and status")
        indexed.append(
            {
                "slug": cells[0].strip("`"),
                "name": cells[1],
                "status": cells[2],
                "path": f"memory/projects/{cells[0].strip('`')}/",
            }
        )
    if not indexed:
        sys.exit("memory/projects.md has no project rows")
    return indexed


def load_project(entry: dict) -> dict:
    folder = PROJECTS / entry["slug"]
    if not folder.is_dir():
        sys.exit(f"missing folder memory/projects/{entry['slug']}/")
    for name in REQUIRED:
        if not (folder / name).is_file():
            sys.exit(f"missing memory/projects/{entry['slug']}/{name}")
    status = parse_status(read(folder / "status.md"))
    research = parse_research(read(folder / "research.md"))
    project = {
        "slug": entry["slug"],
        "name": entry["name"],
        "status": entry["status"],
        "path": entry["path"],
        "stage": status["stage"],
        "attention": status["attention"],
        "scope": status["scope"],
        "leftOff": status["leftOff"],
        "nextStages": status["nextStages"],
        "researchStatus": research["researchStatus"],
        "researchFocus": research["researchFocus"],
        "researchNotes": research["researchNotes"],
        "tasks": parse_tasks(read(folder / "tasks.md")),
        "decisions": parse_decisions(read(folder / "decisions.md")),
        "sessions": parse_sessions(read(folder / "sessions.md")),
    }
    return project


def build() -> dict:
    about = parse_about(read(MEMORY / "about.md"))
    index = parse_project_index(read(MEMORY / "projects.md"))
    projects = [load_project(entry) for entry in index]
    return {
        "about": about,
        "projects": projects,
        "tasks": parse_tasks(read(MEMORY / "tasks.md")),
        "decisions": parse_decisions(read(MEMORY / "decisions.md")),
    }


def main() -> None:
    data = build()
    payload = json.dumps(data, ensure_ascii=False, indent=2)
    payload = payload.replace("<", "\\u003c")
    text = (
        "/* Generated by scripts/build.py. Edit the markdown, then rebuild. */\n"
        "window.DANIEL_OS = "
        + payload
        + ";\n"
    )
    OUT.write_text(text, encoding="utf-8")
    print(
        f"wrote {OUT.relative_to(ROOT)} "
        f"projects={len(data['projects'])} "
        f"tasks={len(data['tasks'])} "
        f"decisions={len(data['decisions'])}"
    )


if __name__ == "__main__":
    main()
