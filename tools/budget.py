#!/usr/bin/env python3
"""Measure the reading cost of a build, per front door.

An agent that follows the skills exactly reads a fixed set of SKILL.md
files, the files those name outside the lists (`FIXED_READS`), plus
every reference the builder's reading list names, before it writes
application code. Everything it reads is re-sent on every
later turn, so this number is a release metric: reported against a
target of 30,000 words per front door, and held under a ceiling
(`--check` fails when a path grows past it). A cut lowers the ceiling.
A raise is a record, kept in `CEILINGS` below: the findings the words
are for, and the signal that will show whether they earned their
place; words whose signal fails move into a mechanism and come back
out (docs/findings-ingestion.md, "The managed budget"). `--ceilings`
prints the record.

The reading list comes from the references' frontmatter (`step:`,
`applies:`, `always:`, `when:`; see skills/_template.md): every
reference with `always: true`, plus every reference whose `step` is a
build step and whose `applies` includes the front door. The "minimal"
column leaves out the ones with a `when:` condition for that front
door.

Usage:
    tools/budget.py                    # table for every front door
    tools/budget.py --json
    tools/budget.py --check            # README table current; every path under its ceiling
    tools/budget.py --readme write     # refresh the README's budget table
    tools/budget.py --ceilings         # each ceiling: what it allows, and what judges it
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path

import reflib

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ROOT / "skills"

FRONT_DOORS = ("mcp-ui", "web-app", "backend-only")

# SKILL.md files every build of a front door reads in full, in order:
# the router, the build spine, the front door's delta, the feature
# workflow and run. Backend-only work starts from the python skill. The
# dashboard skill left the list on 2026-10-18: the build skill carries
# the build-time procedure, and the skill is read when the user asks.
SKILLS_READ = {
    "mcp-ui": ["app", "build", "mcp-ui", "feature", "run"],
    "web-app": ["app", "build", "web-app", "feature", "run"],
    "backend-only": ["python", "feature", "run"],
}

# Files outside the reading lists that the build SKILL.md tells every
# build to read in full, counted with the SKILL.md files. Empty since
# 2026-10-18: flywheel.md's first-build parts (the prototype card, the
# Tone, the ask, the decisions log) and the templates README's two rules
# (the scaffold's own files are never edited; vite.config.ts is copied
# exactly) and copy command moved into the build skill, and the rest of
# each is read on a condition its text names (tools/read-marks.py showed
# 4 of 7 builds never opening either).
FIXED_READS = {
    "mcp-ui": [],
    "web-app": [],
    "backend-only": [],
}

# Words on each front door's minimal path to aim for.
TARGET = 30000

@dataclass(frozen=True)
class Ceiling:
    """The most words a front door's minimal path may hold, and why.

    A cut lowers `words` and names itself in `closes` (what moved into
    a mechanism), with an empty `signal`. A raise names the findings
    the allowed words are for and the signal that will show whether
    they earned their place: none of them reported again by a project
    built after the words landed, and the eval graders that cover
    them. A raise with no signal is not a raise; it is a leak.
    """

    words: int
    was: int      # the ceiling this one replaced
    since: str    # the date it was set
    closes: str   # the findings the words are for (a raise), or the cut
    signal: str   # what judges the words; empty for a cut


# `--check` fails above these. The first records are the raise of
# 2026-10-10, when every path sat within 200 words of a ceiling that
# until then only moved down, for the prose in wave 3 of
# docs/findings-ingestion.md: about 1,000 words on the widest path,
# plus a reserve. Prose outside the minimal path (a reference with a
# `when:`) draws on nothing.
_WAVE_3_SIGNAL = (
    "no finding named here is reported again by a project built after its "
    "words landed (findings/, sightings); the design-roles, design-history "
    "and design-accept-gate graders stay green"
)
_WAVE_3_PYTHON = (
    "P3.174 (feature/SKILL.md); P3.153 (servicer-reader.md); P3.166, P3.167 "
    "(servicer-authorizer.md); P3.191 and the auth-roles pointer "
    "(auth-custom-predicates.md); P3.102 (lifecycle-initialize-hook.md)"
)
_WAVE_3_BUILD = "P2.48, P3.194, P3.186 (build/SKILL.md)"
_WAVE_3_REACT = "P2.43, P3.38, P3.141, P3.151, P3.158, P4.34 (react-generated-client.md)"
# The second raise of 2026-10-10 is a correction, not new words: the
# build SKILL.md already sent every build to flywheel.md and the
# templates' README, and an MCP UI to web-app's ui-design.md, and the
# budget counted none of them (the adversarial pass of 2026-10-10,
# item 5). The words were on the path; now the number says so.
_COUNTED = (
    "build/references/flywheel.md and build/templates/README.md, read by every "
    "build (Accept the Design, Step 2), counted at last"
)
# The third raise of 2026-10-10: the design conversation and the
# one-feature-first prototype, after the user asked for a faster, more
# involved prototype loop (a ten-feature build had run an hour and a
# half with nothing handed off). About three hundred words net on each
# front door, after cuts elsewhere in the build skill.
_SLICES = (
    "the design conversation: assumptions first, the whole initial prototype "
    "said object by object with each decision, the review on it running, and "
    "a slice of the model per feature after it (build Design Phase items 0 "
    "and 1, Accept the Design, Step 7, the Update Flow; feature Step 1)"
)
_SLICES_SIGNAL = (
    "the assumes-first and narrates-objects graders on the design cases stay "
    "green with the plugin, and no build is reported as having asked before "
    "the prototype or created an object without saying so"
)
# 2026-10-11: the first build teaches Reboot as it goes, a sentence per
# step in the user's nouns (build, "Teach as you build"), after the user
# asked for it; about a hundred and thirty words on each front door.
_TEACH = "teaching Reboot as the first prototype builds (build, Teach as you build)"
_TEACH_SIGNAL = "the teaches-reboot grader on the skip and accept gates stays green with the plugin"
# 2026-10-11, later: the narration's density, after a build showed three
# lines in three minutes (build head, Reading is narrated; app, Voice).
_NARRATE = ("narration as statements of fact at the level of the domain, with the "
            "Plugin Browser's writing standard adapted (why before what, short sentences, "
            "no dashes) and the model paragraph at the head of the build skill (How the "
            "build talks; app, Voice; flywheel, Tone)")
# 2026-10-11, last: the user's designs came out more interesting when
# asked for "highly visual and highly interactive"; it is the default now.
_VISUAL = ("highly visual and interactive by default: the domain's shape as the primary "
           "view, work done on it, live updates (ui-design.md; build, The look)")
_VISUAL_SIGNAL = ("the design-look evals stay green, and a first build's screenshots show "
                  "a drawn primary view with direct manipulation unless plain was asked")
# 2026-10-18, a correction like _COUNTED: api-errors.md, servicer-transaction.md
# and state-nested-models.md were listed as conditional, and every build read
# them (tools/read-marks.py: 7 of 7 of this checkout's builds since
# 2026-10-01). Their conditions hold for every app, so they are
# unconditional now and the path counts them.
_READ_ANYWAY = ("api-errors.md, servicer-transaction.md and state-nested-models.md, read by "
                "every build though listed as conditional (tools/read-marks.py), counted at last")
_READ_ANYWAY_SIGNAL = ("tools/read-marks.py keeps showing them read whole in every build; the "
                       "design graders stay green")
CEILINGS = {
    "mcp-ui": Ceiling(
        45500, was=45500, since="2026-10-18",
        closes="the feature spec's next steps name the review and its answers, and the brief says the sample data is seeded only in development (build, How the build talks, report 2; Design Phase, item 0), 2026-10-18: about thirty words on each front door, for the explains-the-stop and demo-data graders; before that: "
               "lifecycle-seeding.md merged into lifecycle-initialize-hook.md, one frame for one situation, every Never, Limit and error row kept, 2026-10-18; before that: "
               "rpc-constructor-calls.md and rpc-refs.md merged into rpc-calls.md, one frame for one situation, every Never, Limit and error row kept, 2026-10-18; before that: "
               "auth-allow-deny.md, auth-allow-if.md and auth-built-in-predicates.md merged into auth-rules.md, one frame for one situation, every Never, Limit and error row kept, 2026-10-18; before that: "
               "the dashboard skill off the fixed reads, 2026-10-18: the build-time procedure (start, probe, whose port, open once, say nothing, on failure carry on) is in the build skill; the skill is read when the user asks; before that: "
               "reading-list entries for the files every build opens are the path alone (`list: path`, set from tools/read-marks.py), 2026-10-18; before that: "
               f"{_READ_ANYWAY}; before that: "
               "the templates README off the fixed path, 2026-10-18: its two rules (the scaffold's own files are never edited; vite.config.ts is copied exactly) and the copy command moved into build Step 2; the file table is read when a file's job is in question (tools/read-marks.py: 4 of 7 builds never opened it); before that: "
               "flywheel.md off the fixed path, 2026-10-18: the prototype card, the Tone, the ask and the decisions log moved into the build skill (Step 2.5, Step 7), which every build reads; the rest is read on a change (tools/read-marks.py: 4 of 7 builds never opened flywheel.md); before that: "
               "the wording pass of 2026-10-18 (restatements said once, in the build, app, feature, run, dashboard, python and front-door skills, flywheel.md and the templates README; no rule removed); before that: "
               f"{_VISUAL}; {_NARRATE}; {_TEACH}; before that: {_SLICES}; {_COUNTED}, and "
               f"web-app/references/ui-design.md, which mcp-ui/SKILL.md names as "
               f"the principles every front door follows; P1.23, P4.26 "
               f"(mcp-ui/SKILL.md); P4.25, P4.27, P4.32 (api-method-types.md); "
               f"P3.175 (api-state-shapes.md); {_WAVE_3_BUILD}; {_WAVE_3_REACT}; "
               f"{_WAVE_3_PYTHON}",
        signal="the explains-the-stop and demo-data graders stay green with the plugin; "
               f"{_READ_ANYWAY_SIGNAL}; {_VISUAL_SIGNAL}; {_TEACH_SIGNAL}; {_SLICES_SIGNAL}; {_WAVE_3_SIGNAL}"),
    "web-app": Ceiling(
        43100, was=43000, since="2026-10-18",
        closes="the feature spec's next steps name the review and its answers, and the brief says the sample data is seeded only in development (build, How the build talks, report 2; Design Phase, item 0), 2026-10-18: about thirty words on each front door, for the explains-the-stop and demo-data graders; before that: "
               "lifecycle-seeding.md merged into lifecycle-initialize-hook.md, one frame for one situation, every Never, Limit and error row kept, 2026-10-18; before that: "
               "rpc-constructor-calls.md and rpc-refs.md merged into rpc-calls.md, one frame for one situation, every Never, Limit and error row kept, 2026-10-18; before that: "
               "auth-allow-deny.md, auth-allow-if.md and auth-built-in-predicates.md merged into auth-rules.md, one frame for one situation, every Never, Limit and error row kept, 2026-10-18; before that: "
               "the dashboard skill off the fixed reads, 2026-10-18: the build-time procedure (start, probe, whose port, open once, say nothing, on failure carry on) is in the build skill; the skill is read when the user asks; before that: "
               "reading-list entries for the files every build opens are the path alone (`list: path`, set from tools/read-marks.py), 2026-10-18; before that: "
               f"{_READ_ANYWAY}; before that: "
               "the templates README off the fixed path, 2026-10-18: its two rules (the scaffold's own files are never edited; vite.config.ts is copied exactly) and the copy command moved into build Step 2; the file table is read when a file's job is in question (tools/read-marks.py: 4 of 7 builds never opened it); before that: "
               "flywheel.md off the fixed path, 2026-10-18: the prototype card, the Tone, the ask and the decisions log moved into the build skill (Step 2.5, Step 7), which every build reads; the rest is read on a change (tools/read-marks.py: 4 of 7 builds never opened flywheel.md); before that: "
               "the wording pass of 2026-10-18 (restatements said once, in the build, app, feature, run, dashboard, python and front-door skills, flywheel.md and the templates README; no rule removed); before that: "
               f"{_VISUAL}; {_NARRATE}; {_TEACH}; before that: {_SLICES}; {_COUNTED}; {_WAVE_3_BUILD}; "
               f"{_WAVE_3_REACT}; P3.94 (react-client.md); {_WAVE_3_PYTHON}",
        signal="the explains-the-stop and demo-data graders stay green with the plugin; "
               f"{_READ_ANYWAY_SIGNAL}; {_VISUAL_SIGNAL}; {_TEACH_SIGNAL}; {_SLICES_SIGNAL}; {_WAVE_3_SIGNAL}"),
    "backend-only": Ceiling(
        27400, was=27500, since="2026-10-18",
        closes="lifecycle-seeding.md merged into lifecycle-initialize-hook.md, one frame for one situation, every Never, Limit and error row kept, 2026-10-18; before that: "
               "rpc-constructor-calls.md and rpc-refs.md merged into rpc-calls.md, one frame for one situation, every Never, Limit and error row kept, 2026-10-18; before that: "
               "auth-allow-deny.md, auth-allow-if.md and auth-built-in-predicates.md merged into auth-rules.md, one frame for one situation, every Never, Limit and error row kept, 2026-10-18; before that: "
               "reading-list entries for the files every build opens are the path alone (`list: path`, set from tools/read-marks.py), 2026-10-18; before that: "
               f"{_READ_ANYWAY}; before that: "
               "the wording pass of 2026-10-18 (restatements said once, in the build, app, feature, run, dashboard, python and front-door skills, flywheel.md and the templates README; no rule removed); before that: " + _WAVE_3_PYTHON,
        signal=f"{_READ_ANYWAY_SIGNAL}; no finding named here is reported again by a "
               "project built after its words landed (findings/, sightings)"),
}

README_LABELS = {"mcp-ui": "MCP UI", "web-app": "Web App", "backend-only": "Backend only"}


def words(path: Path) -> int:
    return len(path.read_text(encoding="utf-8").split())


@dataclass
class Item:
    path: Path
    step: str
    conditional: bool

    @property
    def rel(self) -> str:
        return str(self.path.relative_to(SKILLS))


@dataclass
class Report:
    front_door: str
    fixed: list[tuple[str, int]] = field(default_factory=list)
    items: list[Item] = field(default_factory=list)

    def by_step(self) -> dict[str, list[Item]]:
        out: dict[str, list[Item]] = {}
        for item in self.items:
            out.setdefault(item.step, []).append(item)
        return out

    def total(self, minimal: bool) -> int:
        fixed = sum(n for _, n in self.fixed)
        refs = sum(
            words(i.path) for i in self.items if not (minimal and i.conditional)
        )
        return fixed + refs


def measure(front_door: str, refs: list) -> Report:
    report = Report(front_door)
    report.fixed = [(f"{s}/SKILL.md", words(SKILLS / s / "SKILL.md"))
                    for s in SKILLS_READ[front_door]]
    report.fixed += [(f, words(SKILLS / f)) for f in FIXED_READS[front_door]]
    for r in reflib.always_list(refs, front_door):
        report.items.append(Item(r.path, "always", False))
    for step in reflib.BUILD_STEPS:
        for r in reflib.reading_list(refs, front_door, step):
            report.items.append(Item(r.path, step, bool(r.when(front_door))))
    return report


def print_table(report: Report) -> None:
    print(f"## {report.front_door}\n")
    print(f"{'step':<14}{'files':>6}{'words':>9}{'minimal':>9}")
    fixed = sum(n for _, n in report.fixed)
    print(f"{'SKILL.md':<14}{len(report.fixed):>6}{fixed:>9}{fixed:>9}")
    for step, items in report.by_step().items():
        all_words = sum(words(i.path) for i in items)
        minimal = sum(words(i.path) for i in items if not i.conditional)
        print(f"{step:<14}{len(items):>6}{all_words:>9}{minimal:>9}")
    total, minimal = report.total(False), report.total(True)
    print(f"{'total':<14}{len(report.fixed) + len(report.items):>6}{total:>9}{minimal:>9}")
    print(f"\n~{round(minimal * 4 / 3):,} tokens on the minimal path; "
          f"ceiling {CEILINGS[report.front_door].words:,}, target {TARGET:,}\n")


def print_ceilings() -> None:
    for fd in FRONT_DOORS:
        c = CEILINGS[fd]
        print(f"{README_LABELS[fd]}: {c.words:,} words, was {c.was:,}, since {c.since}")
        print(f"  for:     {c.closes}")
        print(f"  judged:  {c.signal or '(a cut; nothing to judge)'}")


def readme_text(reports: list[Report]) -> tuple[Path, str, str]:
    """The README, as it is and as the budget table should make it."""
    rows = ["| Front door | Words on the minimal path | Ceiling | Target |",
            "| --- | ---: | ---: | ---: |"]
    for r in reports:
        rows.append(f"| {README_LABELS[r.front_door]} | {r.total(True):,} "
                    f"| {CEILINGS[r.front_door].words:,} | {TARGET:,} |")
    path = ROOT / "README.md"
    text = path.read_text(encoding="utf-8")
    m = re.search(r"(<!-- budget:start[^>]*-->\n)(.*?)(<!-- budget:end -->)", text, re.S)
    if not m:
        print("README.md has no budget:start/budget:end region", file=sys.stderr)
        sys.exit(1)
    return path, text, text[: m.start(2)] + "\n".join(rows) + "\n" + text[m.end(2):]


def check(reports: list[Report]) -> int:
    problems = []
    _, current, wanted = readme_text(reports)
    if current != wanted:
        problems.append("README.md budget table is stale (run tools/budget.py --readme write)")
    for r in reports:
        ceiling = CEILINGS[r.front_door].words
        if r.total(True) > ceiling:
            problems.append(f"{README_LABELS[r.front_door]}: {r.total(True):,} words on the "
                            f"minimal path, over its ceiling of {ceiling:,}; cut, or "
                            "record a raise in CEILINGS (tools/budget.py): the findings "
                            "the words are for and the signal that judges them")
    for p in problems:
        print(f"budget: {p}", file=sys.stderr)
    if not problems:
        print("budget: " + ", ".join(
            f"{README_LABELS[r.front_door]} {r.total(True):,}/{CEILINGS[r.front_door].words:,}"
            for r in reports))
    return 1 if problems else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--verbose", "-v", action="store_true", help="list every file")
    parser.add_argument("--check", action="store_true",
                        help="the README table is current and every path is under its ceiling")
    parser.add_argument("--readme", choices=("write",), help="rewrite the README's budget table")
    parser.add_argument("--ceilings", action="store_true",
                        help="each ceiling: what it allows, and what judges it")
    args = parser.parse_args()

    if args.ceilings:
        print_ceilings()
        return 0

    refs = reflib.load_refs()
    reports = [measure(fd, refs) for fd in FRONT_DOORS]

    if args.check:
        return check(reports)
    if args.readme:
        path, _, wanted = readme_text(reports)
        path.write_text(wanted, encoding="utf-8")
        return 0
    if args.json:
        print(json.dumps(
            {
                r.front_door: {
                    "fixed": dict(r.fixed),
                    "references": [
                        {"path": i.rel, "step": i.step, "conditional": i.conditional,
                         "words": words(i.path)}
                        for i in r.items
                    ],
                    "total_words": r.total(False),
                    "minimal_words": r.total(True),
                    "ceiling": CEILINGS[r.front_door].words,
                    "ceiling_record": asdict(CEILINGS[r.front_door]),
                }
                for r in reports
            },
            indent=2,
        ))
        return 0
    for r in reports:
        print_table(r)
        if args.verbose:
            for i in r.items:
                flag = " (conditional)" if i.conditional else ""
                print(f"  {i.step:<10} {words(i.path):>6}  {i.rel}{flag}")
            print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
