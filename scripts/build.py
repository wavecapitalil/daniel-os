#!/usr/bin/env python3
"""Compile memory/*.md into data.js. No third-party packages.

Run from anywhere:

    python3 scripts/build.py

The dashboard loads data.js with a script tag, so the generated file has to
sit next to dashboard.html. Re-run this after editing markdown, then commit
data.js with the markdown change.

Market quotes are fetched at build time from public endpoints. A missing
quote is null — this script never fills in a price. Personal mail is read
only from memory/inbox.local.md, and only when DANIEL_OS_PUBLIC_BUILD is
not set. GitHub Pages sets that variable so the public site stays empty.
"""

from __future__ import annotations

import json
import math
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MEMORY = ROOT / "memory"
PROJECTS = MEMORY / "projects"
OUT = ROOT / "data.js"
INBOX_LOCAL = MEMORY / "inbox.local.md"

REQUIRED = ("status.md", "tasks.md", "decisions.md", "research.md", "sessions.md")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
UA = "Mozilla/5.0 (compatible; daniel-os/1.0)"

# chartPreviousClose is the first close in the requested range, not the
# previous session. Daily change comes from fulldayChangePercent.
QUADRANTS = (
    {
        "id": "us",
        "titleHe": "מדדים ארה״ב",
        "titleEn": "US indices",
        "quotes": (
            {"ticker": "SPX", "nameHe": "S&P 500", "nameEn": "S&P 500", "yahoo": ("^GSPC",), "hints": ("s&p 500", "gspc"), "hint": 2, "lo": 500, "hi": 50000},
            {"ticker": "NDX", "nameHe": "נאסד״ק 100", "nameEn": "NASDAQ 100", "yahoo": ("^NDX",), "hints": ("nasdaq", "ndx"), "hint": 2, "lo": 1000, "hi": 100000},
            {"ticker": "RUT", "nameHe": "ראסל 2000", "nameEn": "Russell 2000", "yahoo": ("^RUT",), "hints": ("russell", "rut"), "hint": 2, "lo": 200, "hi": 30000},
            {"ticker": "VIX", "nameHe": "מדד התנודתיות", "nameEn": "CBOE Volatility Index", "yahoo": ("^VIX",), "hints": ("vix", "volatility"), "hint": 2, "lo": 3, "hi": 120},
        ),
    },
    {
        "id": "il",
        "titleHe": "מדדים ישראל",
        "titleEn": "Israel indices",
        "quotes": (
            {"ticker": "TA35", "nameHe": "ת״א 35", "nameEn": "TA-35", "yahoo": ("TA35.TA", "^TA35.TA"), "hints": ("ta-35", "ta35"), "hint": 2, "lo": 200, "hi": 30000},
            {"ticker": "TA125", "nameHe": "ת״א 125", "nameEn": "TA-125", "yahoo": ("^TA125.TA", "TA125.TA"), "hints": ("ta-125", "ta125"), "hint": 2, "lo": 200, "hi": 30000},
            {"ticker": "TA90", "nameHe": "ת״א 90", "nameEn": "TA-90", "yahoo": ("TA90.TA", "^TA90.TA"), "hints": ("ta-90", "ta90"), "hint": 2, "lo": 200, "hi": 30000},
            {"ticker": "USD/ILS", "nameHe": "דולר/שקל", "nameEn": "USD/ILS", "yahoo": ("ILS=X",), "hints": ("usd/ils", "ils=x"), "hint": 4, "lo": 2, "hi": 8},
        ),
    },
    {
        "id": "cmd",
        "titleHe": "סחורות",
        "titleEn": "Commodities",
        "quotes": (
            {"ticker": "GC", "nameHe": "זהב", "nameEn": "Gold", "yahoo": ("GC=F",), "hints": ("gold",), "hint": 2, "lo": 200, "hi": 20000},
            {"ticker": "SI", "nameHe": "כסף", "nameEn": "Silver", "yahoo": ("SI=F",), "hints": ("silver",), "hint": 2, "lo": 5, "hi": 250},
            {"ticker": "CL", "nameHe": "נפט גולמי", "nameEn": "Crude Oil", "yahoo": ("CL=F",), "hints": ("crude", "oil"), "hint": 2, "lo": 5, "hi": 400},
            {"ticker": "HG", "nameHe": "נחושת", "nameEn": "Copper", "yahoo": ("HG=F",), "hints": ("copper",), "hint": 3, "lo": 0.5, "hi": 30},
        ),
    },
    {
        "id": "crypto",
        "titleHe": "קריפטו",
        "titleEn": "Crypto",
        "quotes": (
            {"ticker": "BTC", "nameHe": "ביטקוין", "nameEn": "Bitcoin", "yahoo": ("BTC-USD",), "hints": ("bitcoin", "btc"), "gecko": "bitcoin", "hint": 2, "lo": 1000, "hi": 1000000},
            {"ticker": "ETH", "nameHe": "אתריום", "nameEn": "Ethereum", "yahoo": ("ETH-USD",), "hints": ("ethereum", "eth"), "gecko": "ethereum", "hint": 2, "lo": 50, "hi": 100000},
            {"ticker": "SOL", "nameHe": "סולנה", "nameEn": "Solana", "yahoo": ("SOL-USD",), "hints": ("solana", "sol"), "gecko": "solana", "hint": 2, "lo": 1, "hi": 10000},
        ),
    },
)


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


def parse_inbox_items(block: str) -> list[dict]:
    parts = re.split(r"(?m)^### ", block)
    items = []
    for part in parts[1:]:
        lines = part.split("\n", 1)
        item_id = lines[0].strip()
        body = lines[1] if len(lines) > 1 else ""
        fields: dict[str, str] = {"id": item_id}
        takeaways: list[str] = []
        for line in body.splitlines():
            match = re.match(r"^-\s+([A-Za-z0-9_-]+):\s*(.*)$", line.strip())
            if not match:
                continue
            key, val = match.group(1), match.group(2).strip()
            if key == "takeaway":
                if val:
                    takeaways.append(val)
            elif key == "takeaways":
                takeaways.extend(bit.strip() for bit in re.split(r"\s*\|\|\s*", val) if bit.strip())
            else:
                fields[key] = val
        if takeaways:
            fields["takeaways"] = takeaways[:2]
        items.append(fields)
    return items


def normalize_actionable(fields: dict) -> dict | None:
    sender = str(fields.get("from", "")).strip()
    subject = str(fields.get("subject", "")).strip()
    if not sender and not subject:
        return None
    return {
        "id": str(fields.get("id", "")).strip(),
        "from": sender,
        "subject": subject,
        "urgency": str(fields.get("urgency", "")).strip().lower(),
        "age": str(fields.get("age", "")).strip(),
        "summary": str(fields.get("summary", "")).strip(),
    }


def normalize_letter(fields: dict) -> dict | None:
    publication = str(fields.get("publication", "")).strip()
    title = str(fields.get("title", "")).strip()
    raw = fields.get("takeaways") or []
    if isinstance(raw, str):
        raw = [bit.strip() for bit in re.split(r"\s*\|\|\s*", raw) if bit.strip()]
    takeaways = [str(bit).strip() for bit in raw if str(bit).strip()][:2]
    if not publication and not title:
        return None
    return {
        "id": str(fields.get("id", "")).strip(),
        "publication": publication,
        "title": title,
        "takeaways": takeaways,
    }


def parse_inbox(text: str) -> dict:
    _, body = sections(text)
    actionable = []
    for fields in parse_inbox_items(body.get("Actionable", "")):
        item = normalize_actionable(fields)
        if item:
            actionable.append(item)
    newsletters = []
    for fields in parse_inbox_items(body.get("Newsletters", "")):
        item = normalize_letter(fields)
        if item:
            newsletters.append(item)
    return {"actionable": actionable, "newsletters": newsletters}


def empty_inbox() -> dict:
    return {"mode": "local-only", "actionable": [], "newsletters": []}


def load_inbox() -> dict:
    """Mail stays off the public build. Local preview can read the gitignored file."""
    if os.environ.get("DANIEL_OS_PUBLIC_BUILD") == "1":
        print("inbox skipped: public build", file=sys.stderr)
        return empty_inbox()
    if not INBOX_LOCAL.is_file():
        return empty_inbox()
    try:
        parsed = parse_inbox(INBOX_LOCAL.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"warning: inbox.local.md skipped ({exc})", file=sys.stderr)
        return empty_inbox()
    print(
        "warning: data.js includes the local inbox. Do not commit it.",
        file=sys.stderr,
    )
    return {
        "mode": "local-only",
        "actionable": parsed["actionable"],
        "newsletters": parsed["newsletters"],
    }


def stage_marks(stage: str) -> int:
    key = (stage or "").strip().lower().rstrip(".")
    if key in {"done", "complete", "completed", "shipped"}:
        return 4
    if key in {"review", "late stage"}:
        return 3
    if key in {"active", "in progress", "in_progress", "stalled", "blocked"}:
        return 2
    return 1


def tasks_for_project(project: dict, global_tasks: list[dict]) -> list[dict]:
    seen = set()
    merged = []
    related = list(project["tasks"]) + [
        task for task in global_tasks if task.get("project") == project["slug"]
    ]
    for task in related:
        if task["id"] in seen:
            continue
        seen.add(task["id"])
        merged.append(task)
    return merged


def build_pipeline(projects: list[dict], global_tasks: list[dict]) -> list[dict]:
    """One row per project on the active index, in index order."""
    rows = []
    for project in projects:
        related = tasks_for_project(project, global_tasks)
        open_tasks = [task for task in related if task.get("status") != "done"]
        blocked = [task for task in open_tasks if task.get("status") == "blocked"]
        high = [task for task in open_tasks if task.get("priority") == "high"]
        stalled = (
            project.get("attention") == "stalled"
            or project.get("status") == "stalled"
            or (project.get("stage") or "").strip().lower().rstrip(".") == "stalled"
        )
        signal = ""
        chosen = None
        if blocked:
            signal = "blocked"
            chosen = blocked[0]
        elif high:
            signal = "high"
            chosen = high[0]
        elif stalled:
            signal = "stalled"
        task_title = ""
        task_next = ""
        if chosen:
            task_title = chosen.get("title") or ""
            task_next = chosen.get("next") or ""
            if task_next == task_title:
                task_next = ""
        elif stalled:
            for step in project.get("nextStages") or []:
                plain = step.strip().rstrip(".").lower()
                if plain and plain not in {"not set", "לא הוגדר"}:
                    task_next = step
                    break
        rows.append(
            {
                "slug": project["slug"],
                "name": project["name"],
                "status": project["status"],
                "stage": project["stage"],
                "attention": project["attention"],
                "stageMarks": stage_marks(project.get("stage") or ""),
                "needsAttention": bool(signal),
                "signal": signal,
                "signalTask": task_title,
                "signalNext": task_next,
            }
        )
    return rows


def http_json(url: str, timeout: float = 8) -> dict:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": UA, "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    if not isinstance(payload, dict):
        raise ValueError("expected a JSON object")
    return payload


def finite(value) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = float(value)
    if not math.isfinite(number):
        return None
    return number


def change_from_closes(result: dict) -> float | None:
    quotes = ((result.get("indicators") or {}).get("quote") or [{}])[0] or {}
    closes = []
    for value in quotes.get("close") or []:
        number = finite(value)
        if number is not None and number > 0:
            closes.append(number)
    if len(closes) < 2 or closes[-2] == 0:
        return None
    return (closes[-1] - closes[-2]) / closes[-2] * 100.0


def parse_yahoo(data: dict, symbol: str, hints: tuple[str, ...], default_hint: int) -> dict | None:
    result = ((data.get("chart") or {}).get("result") or [None])[0]
    if not isinstance(result, dict):
        return None
    meta = result.get("meta") or {}
    got = str(meta.get("symbol") or "")
    if got and got.upper() != symbol.upper():
        return None
    blob = " ".join(
        [
            str(meta.get("shortName") or ""),
            str(meta.get("longName") or ""),
            got,
        ]
    ).lower()
    if hints and not any(hint.lower() in blob for hint in hints):
        return None
    price = finite(meta.get("regularMarketPrice"))
    if price is None or price <= 0:
        price = finite(meta.get("fulldayPrice"))
    if price is None or price <= 0:
        return None
    change = finite(meta.get("fulldayChangePercent"))
    if change is None:
        change = finite(meta.get("regularMarketChangePercent"))
    if change is None:
        change = change_from_closes(result)
    if change is None:
        return None
    hint = meta.get("priceHint")
    try:
        hint = int(hint)
    except (TypeError, ValueError):
        hint = default_hint
    hint = max(0, min(hint, 4))
    return {
        "price": round(price, 6),
        "changePct": round(change, 4),
        "priceHint": hint,
        "source": "Yahoo Finance",
    }


def yahoo_quote(symbol: str, hints: tuple[str, ...], default_hint: int) -> dict:
    encoded = urllib.parse.quote(symbol, safe="")
    last = "no quote"
    for host in ("query1", "query2"):
        url = (
            f"https://{host}.finance.yahoo.com/v8/finance/chart/{encoded}"
            "?interval=1d&range=10d"
        )
        try:
            data = http_json(url)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, ValueError, OSError) as exc:
            last = str(exc)
            continue
        parsed = parse_yahoo(data, symbol, hints, default_hint)
        if parsed:
            return parsed
        last = "rejected response"
    raise RuntimeError(last)


def in_range(spec: dict, price: float, change: float) -> bool:
    if not math.isfinite(price) or not math.isfinite(change):
        return False
    if price < spec["lo"] or price > spec["hi"]:
        return False
    if abs(change) > 1000:
        return False
    return True


def fetch_quote(spec: dict) -> tuple[str, dict | None, str]:
    ticker = spec["ticker"]
    last = "no quote"
    for symbol in spec["yahoo"]:
        try:
            hit = yahoo_quote(symbol, spec["hints"], spec["hint"])
        except Exception as exc:
            last = str(exc)
            continue
        if in_range(spec, hit["price"], hit["changePct"]):
            return ticker, hit, ""
        last = "out of range"
    return ticker, None, last


def fetch_gecko(ids: list[str]) -> dict:
    joined = ",".join(ids)
    url = (
        "https://api.coingecko.com/api/v3/simple/price"
        f"?ids={urllib.parse.quote(joined)}&vs_currencies=usd&include_24hr_change=true"
    )
    data = http_json(url)
    found = {}
    for coin_id, row in data.items():
        if not isinstance(row, dict):
            continue
        price = finite(row.get("usd"))
        change = finite(row.get("usd_24h_change"))
        if price is None or change is None or price <= 0:
            continue
        found[coin_id] = {
            "price": round(price, 6),
            "changePct": round(change, 4),
            "priceHint": 2,
            "source": "CoinGecko",
        }
    return found


def blank_quote(spec: dict) -> dict:
    return {
        "ticker": spec["ticker"],
        "nameHe": spec["nameHe"],
        "nameEn": spec["nameEn"],
        "price": None,
        "changePct": None,
        "priceHint": spec["hint"],
        "source": None,
    }


def load_market() -> tuple[str, list[dict], int, int]:
    updated = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    specs = [spec for quad in QUADRANTS for spec in quad["quotes"]]
    results: dict[str, tuple[dict | None, str]] = {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        for ticker, hit, err in pool.map(fetch_quote, specs):
            results[ticker] = (hit, err)
    misses = [spec for spec in specs if spec.get("gecko") and results.get(spec["ticker"], (None, ""))[0] is None]
    if misses:
        try:
            gecko = fetch_gecko([spec["gecko"] for spec in misses])
        except Exception as exc:
            gecko = {}
            print(f"market coingecko skipped: {exc}", file=sys.stderr)
        for spec in misses:
            hit = gecko.get(spec["gecko"])
            if hit and in_range(spec, hit["price"], hit["changePct"]):
                results[spec["ticker"]] = (hit, "")
    quadrants = []
    ok = 0
    for quad in QUADRANTS:
        quotes = []
        for spec in quad["quotes"]:
            hit, err = results.get(spec["ticker"], (None, "no quote"))
            if hit:
                quotes.append(
                    {
                        "ticker": spec["ticker"],
                        "nameHe": spec["nameHe"],
                        "nameEn": spec["nameEn"],
                        "price": hit["price"],
                        "changePct": hit["changePct"],
                        "priceHint": hit["priceHint"],
                        "source": hit["source"],
                    }
                )
                ok += 1
            else:
                print(f"market missing {spec['ticker']}: {err}", file=sys.stderr)
                quotes.append(blank_quote(spec))
        quadrants.append(
            {
                "id": quad["id"],
                "titleHe": quad["titleHe"],
                "titleEn": quad["titleEn"],
                "quotes": quotes,
            }
        )
    return updated, quadrants, ok, len(specs)


def assert_shape(data: dict) -> None:
    if data.get("inboxMode") != "local-only":
        sys.exit("inboxMode must stay local-only")
    inbox = data.get("inbox") or {}
    if inbox.get("mode") != "local-only":
        sys.exit("inbox.mode must stay local-only")
    if not isinstance(inbox.get("actionable"), list) or not isinstance(inbox.get("newsletters"), list):
        sys.exit("inbox arrays missing")
    market = data.get("market") or []
    ids = [quad.get("id") for quad in market]
    if ids != ["us", "il", "cmd", "crypto"]:
        sys.exit(f"unexpected market quadrants: {ids}")
    counts = [len(quad.get("quotes") or []) for quad in market]
    if counts != [4, 4, 4, 3]:
        sys.exit(f"unexpected quote counts: {counts}")
    for quad in market:
        for quote in quad["quotes"]:
            price = quote["price"]
            change = quote["changePct"]
            if (price is None) != (change is None):
                sys.exit(f"partial quote for {quote['ticker']}")
            if price is not None and (not isinstance(price, (int, float)) or not isinstance(change, (int, float))):
                sys.exit(f"non-numeric quote for {quote['ticker']}")
    slugs = [project["slug"] for project in data["projects"]]
    got = [row["slug"] for row in data["pipeline"]]
    if got != slugs:
        sys.exit("pipeline drifted from the project index")
    for row in data["pipeline"]:
        marks = row["stageMarks"]
        if not isinstance(marks, int) or marks < 1 or marks > 4:
            sys.exit(f"bad stage marks for {row['slug']}")
        if not isinstance(row["needsAttention"], bool):
            sys.exit(f"bad attention flag for {row['slug']}")


def build() -> dict:
    about = parse_about(read(MEMORY / "about.md"))
    index = parse_project_index(read(MEMORY / "projects.md"))
    projects = [load_project(entry) for entry in index]
    tasks = parse_tasks(read(MEMORY / "tasks.md"))
    updated, market, market_ok, market_total = load_market()
    inbox = load_inbox()
    data = {
        "about": about,
        "projects": projects,
        "tasks": tasks,
        "decisions": parse_decisions(read(MEMORY / "decisions.md")),
        "marketUpdatedAt": updated,
        "market": market,
        "pipeline": build_pipeline(projects, tasks),
        "inboxMode": "local-only",
        "inbox": inbox,
    }
    assert_shape(data)
    data["_marketOk"] = (market_ok, market_total)
    return data


def main() -> None:
    data = build()
    market_ok, market_total = data.pop("_marketOk")
    payload = json.dumps(data, ensure_ascii=False, indent=2)
    payload = payload.replace("<", "\\u003c")
    text = (
        "/* Generated by scripts/build.py. Edit the markdown, then rebuild. */\n"
        "window.DANIEL_OS = "
        + payload
        + ";\n"
    )
    OUT.write_text(text, encoding="utf-8")
    inbox = data["inbox"]
    print(
        f"wrote {OUT.relative_to(ROOT)} "
        f"projects={len(data['projects'])} "
        f"tasks={len(data['tasks'])} "
        f"decisions={len(data['decisions'])} "
        f"market={market_ok}/{market_total} "
        f"pipeline={len(data['pipeline'])} "
        f"inbox={len(inbox['actionable'])}/{len(inbox['newsletters'])}"
    )


if __name__ == "__main__":
    main()
