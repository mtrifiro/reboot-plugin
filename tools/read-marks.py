#!/usr/bin/env python3
"""What real builds read of the reading path, from this machine's transcripts.

`budget.py` says what a build that follows the skills exactly reads before
it writes code. This report says what builds on this machine actually
opened, so the two can be compared: a fixed read nobody opens is a rule
not reaching builds, and an "only when" reference every build opens is a
word on the real path the minimal count leaves out.

It drives the Plugin Browser's transcript reader (`transcripts.py`, under
`PLUGIN_BROWSER_DIR`, default `~/projects/plugin-browser`) over Claude
Code's session files (`~/.claude/projects/<folder>/<session>.jsonl`, or
`--transcripts`). A build is a project whose sessions, taken together,
loaded one of the app-building skills and read at least `--min-read`
items of its reading path whole (an aborted start or a continuation
after compaction is not a build on its own). Each build is compared
against this checkout's path for the front door it loaded.

A mark is the strongest thing a build did with a file: read (the Skill
tool, `Read`, or `cat`), part (`head`, `tail`, `sed -n`), searched
(`Grep`, `Glob`, `grep`, `ls`), or never. Content that reached the agent
another way is not seen.

Builds are split by the plugin they loaded. On this checkout every app
build loads the `build` skill, so a build that did is this checkout's
(`this`); one that loaded a skill this checkout does not have (the next
stack's `guided`, `design`, …), or never loaded `build`, ran another
package (`other`), whose reading lists differ, so its "never" marks on
this checkout's fixed reads mean "not on its list", not "skipped". The
report shows this checkout's own builds by default (`--plugin other`
or `all` for the rest).

Read-only; not a check. Exits 2 when the Browser's reader is not found.

Usage:
    tools/read-marks.py                       # builds since 30 days ago
    tools/read-marks.py --since 2026-10-01 --min-read 12
    tools/read-marks.py --plugin other          # another package's builds
    tools/read-marks.py --plugin all --json
"""

from __future__ import annotations

import argparse
import collections
import datetime as dt
import json
import os
import sys
from pathlib import Path

import reflib

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ROOT / "skills"
APP_SKILLS = {"app", "web-app", "mcp-ui", "build"}


def load_reader():
    browser = Path(os.environ.get("PLUGIN_BROWSER_DIR", str(Path.home() / "projects" / "plugin-browser")))
    src = browser / "backend" / "src"
    if not (src / "transcripts.py").is_file():
        print(f"read-marks: no transcript reader at {src}/transcripts.py "
              "(set PLUGIN_BROWSER_DIR to the Plugin Browser checkout)", file=sys.stderr)
        sys.exit(2)
    sys.path.insert(0, str(src))
    import transcripts  # noqa: E402  (the Browser's reader; stdlib only)
    return transcripts


def path_items(refs, door: str) -> list[tuple[str, str, bool]]:
    """(element path, step, conditional) for a front door's reading path,
    in budget.py's terms: the SKILL.md files, the fixed reads, then each
    step's list."""
    import budget  # the sibling tool; its constants only
    items = [(f"skills/{s}/SKILL.md", "SKILL", False) for s in budget.SKILLS_READ[door]]
    items += [(f"skills/{f}", "fixed", False) for f in budget.FIXED_READS[door]]
    for r in reflib.always_list(refs, door):
        items.append((f"skills/{r.rel}", "always", False))
    for step in reflib.BUILD_STEPS:
        for r in reflib.reading_list(refs, door, step):
            items.append((f"skills/{r.rel}", step, bool(r.when(door))))
    return items


def door_items(refs, door: str) -> list[tuple[str, str, bool]]:
    if door != "both":
        return path_items(refs, door)
    mcp = path_items(refs, "mcp-ui")
    return mcp + [i for i in path_items(refs, "web-app") if i not in mcp]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--since", default=(dt.date.today() - dt.timedelta(days=30)).isoformat(),
                        help="first session date to count (YYYY-MM-DD; default 30 days ago)")
    parser.add_argument("--min-read", type=int, default=12,
                        help="items of the path a project must have read whole to count as a build")
    parser.add_argument("--transcripts", default=str(Path.home() / ".claude" / "projects"))
    parser.add_argument("--plugin", choices=("this", "other", "all"), default="this",
                        help="builds that loaded this checkout's skills, another package's, or every build")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    T = load_reader()
    references = {p.stem: str(p.relative_to(ROOT)) for p in SKILLS.rglob("*.md") if "templates" not in p.parts}
    own_skills = {p.name for p in SKILLS.iterdir() if (p / "SKILL.md").is_file()}
    sessions = []
    for file in T.find_builds(args.transcripts):
        s = T.read_session(file, references)
        if s.started >= args.since and set(s.skills) & APP_SKILLS:
            sessions.append(s)

    def plugin_of(s) -> str:
        loaded_build = "build" in s.skills or any(
            e.path == "skills/build/SKILL.md" and e.kind == "read" for e in s.events)
        return "this" if loaded_build and not (set(s.skills) - own_skills) else "other"

    # One build per project and plugin: the union of its sessions.
    projects: dict[tuple[str, str], dict] = collections.defaultdict(
        lambda: {"done": collections.defaultdict(set), "doors": set(), "dates": set(), "sessions": 0})
    for s in sessions:
        p = projects[(plugin_of(s), s.project)]
        p["sessions"] += 1
        p["doors"].add(T.front_door(s))
        p["dates"].add(s.started[:10])
        for e in s.events:
            p["done"][e.path].add(e.kind)

    refs = reflib.load_refs()
    wanted = {"this": ("this",), "other": ("other",), "all": ("this", "other")}[args.plugin]
    tally: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    meta: dict[str, tuple[str, bool]] = {}
    builds: list[dict] = []
    counted_by_plugin = collections.Counter()
    for (plugin, project), p in sorted(projects.items(), key=lambda kv: min(kv[1]["dates"])):
        doors = p["doors"]
        door = "both" if "both" in doors or {"mcp-ui", "web-app"} <= doors else "mcp-ui" if "mcp-ui" in doors else "web-app"
        items = door_items(refs, door)
        marks = {path: T.mark("reference", "x" if cond else "", p["done"].get(path, set()))
                 for path, _, cond in items}
        read_whole = sum(1 for m in marks.values() if m == "read")
        if read_whole < args.min_read:
            continue
        counted_by_plugin[plugin] += 1
        if plugin not in wanted:
            continue
        builds.append({"date": min(p["dates"]), "project": project, "plugin": plugin, "door": door,
                       "sessions": p["sessions"], "read_whole": read_whole,
                       "never": sum(1 for (path, _, cond) in items if not cond and marks[path] == "skipped")})
        for path, step, cond in items:
            meta[path] = (step, cond)
            tally[path][marks[path]] += 1

    rows = []
    for path, c in tally.items():
        step, cond = meta[path]
        n = sum(c.values())
        rows.append({"path": path[len("skills/"):], "step": step, "conditional": cond, "builds": n,
                     "read": c["read"], "part": c["part"], "searched": c["searched"],
                     "never": c["skipped"], "not_needed": c["not-needed"]})
    unconditional = sorted((r for r in rows if not r["conditional"]),
                           key=lambda r: (-(r["never"] / r["builds"]), r["step"], r["path"]))
    conditional = sorted((r for r in rows if r["conditional"]), key=lambda r: (-r["read"], r["path"]))

    if args.json:
        print(json.dumps({"since": args.since, "sessions": len(sessions), "builds_by_plugin": dict(counted_by_plugin),
                          "builds": builds, "unconditional": unconditional, "conditional": conditional}, indent=2))
        return 0

    print(f"sessions since {args.since}: {len(sessions)}; builds (>= {args.min_read} items read whole): "
          + ", ".join(f"{k} {v}" for k, v in sorted(counted_by_plugin.items())) + f"; shown: {args.plugin}")
    print("\nbuilds: date, project, plugin, front door, sessions, items read whole, unconditional items never read")
    for b in builds:
        print(f"  {b['date']}  {b['project'].rsplit('/', 1)[-1][:32]:<32} {b['plugin']:<5} {b['door']:<7} "
              f"{b['sessions']:>2} {b['read_whole']:>3} {b['never']:>3}")
    if not builds:
        return 0
    print(f"\nunconditional items of the path, by share of builds that never opened them")
    print(f"  {'never':>5} {'step':<9} {'builds':>6} {'read':>4} {'part':>4} {'srch':>4} {'never':>5}  path")
    for r in unconditional:
        print(f"  {r['never'] / r['builds'] * 100:4.0f}% {r['step']:<9} {r['builds']:>6} {r['read']:>4} {r['part']:>4} "
              f"{r['searched']:>4} {r['never']:>5}  {r['path']}")
    by_step: dict[str, list[int]] = collections.defaultdict(lambda: [0, 0])
    for r in unconditional:
        by_step[r["step"]][0] += r["read"]
        by_step[r["step"]][1] += r["builds"]
    print("\nper step, items read whole over items on the path: "
          + ", ".join(f"{k} {v[0]}/{v[1]}" for k, v in by_step.items()))
    read_anyway = [r for r in conditional if r["read"]]
    if read_anyway:
        print("\n\"only when\" references read whole anyway (builds read / builds):")
        for r in read_anyway:
            print(f"  {r['read']:>3}/{r['builds']:<3} {r['path']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
