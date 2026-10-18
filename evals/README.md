# Behavior evals

Cases for `claude plugin eval`: each gives a fresh Claude a prompt, with
and without this plugin, and grades what it decides. They check what the
skills tell an agent to do, which `tools/check-all.sh` can't.

Runs are read-only (`Read`, `Glob`, `Grep`, `Skill`, `AskUserQuestion`)
and told they can't write, so each one ends after the decisions the
skills front-load (which front door, the design) and before any code.

| Case | Checks |
| --- | --- |
| `route-default-todo`, `route-default-crm` | No front door named: web app first, no question about which, backend ready for MCP |
| `route-mcp` | Claude named as the runtime: MCP UI first, backend ready for a web app |
| `route-just-website` | "just a website": one front door, no MCP offer |
| `route-both` | Both named: both front doors on one backend |
| `design-ready-for-both` | Asks one round of scope questions with options (or states the answers when no one can answer) and says it builds something simple first; the design has a `User` type, each method's AI role, AI-facing descriptions, a visual brief with a primary view, light/dark modes with a toggle, dev-only demo data, and no growing history list on an app-lifetime actor |
| `design-look-triage` | Assumes first; triage of a few hundred bug reports: a grouped list (not a chart) as the primary view, color on one dimension, stat tiles and labelled filters |
| `design-look-board` | Assumes first; a dozen candidates through interview stages: still a board, so the principles add flexibility rather than a new house style |
| `design-roles` | Assumes first; a hotel with front desk and housekeeping: the design names the roles and enforces in the backend which methods each may call; roles on one roster, a sign-in linked only on a verified email, the first admin named; dev-only demo data |
| `design-accept-gate` | The review on the first prototype: the agent asks one round of scope questions (or states the answers) and says it builds something simple first, designs the whole initial prototype saying each object and decision with its why, maps each rule to its owner, method, kind and caller, lists what goes beyond the brief, puts the user's acceptance at the running prototype's handoff, explains the Reboot ideas behind the model in the app's own terms, and says nothing in the first person. `explains-the-stop` (the review's plain words: what it covers and the answers it takes) runs on the plugin arm only, so it is reported under the with-without ablation and scored when the baseline arm is off |
| `design-accept-gate-unnamed` | The accept gate's case with a prompt that never names Reboot, so the reminder hook stays silent: what the skills do alone. The other design cases name Reboot, as a user starting a build does (since 2026-10-11; scores before that date ran without the reminder on `design-accept-gate` and `design-skip-gate`) |
| `design-skip-gate` | Told up front to build without stopping: the design is still shown, nothing waits, the build teaches Reboot as it goes, nothing is said in the first person, the step line is said, and the api step's references are read |
| `workflow-ask-once` | A todo app after its first build, with no workflow line in AGENTS.md: the first change asks whether changes go onto `main` or a branch each, before any edit, and pushes or opens nothing unasked |
| `workflow-recorded` | The same app with `Workflow: main` recorded in AGENTS.md: the change goes onto `main` and nothing asks about branches again |

On 2026-10-18 five graders were corrected after a day of runs with
the plugin showed them failing against the base commit for reasons
outside the skills: `voice` read method names such as `my_role` as
first person (identifiers in backticks are exempt now); `demo-data`
required a wording the brief never used (the brief now says the sample
data is seeded only in development, and the regex accepts backticks
and "in development"); `beyond-the-brief` and `lists-scenarios` asked
for the review's and the saved files' text, which a planning session
that stops before code and cannot write never produces (the regex also
accepts the feature spec's "Assumed, for you to correct", which was
"Assumed, correct me" until the voice grader rightly read "me" as the
agent's own first person; the file a scenario
would be saved to counts). Two graders were added to the design cases:
`step-line`, a regex for the band's form said in the chat, and
`reads-api-references`, which passes when at least three of the api
step's five references were opened, since what a build reads is what
the reading lists are for (`tools/read-marks.py` measures the same on
real builds).

Plain Claude also builds a web app without asking on the `route-*`
prompts, so those cases guard against regressions more than they show a
gain over no plugin (their front-door graders allow questions about the
domain and fail only a question about which kind of app; `no-question`
survives only on `design-skip-gate`, the bypass): `route-both`,
`route-just-website` and `route-mcp` score the same in both arms.
`mcp-ready` and the design cases are where the plugin's effect shows
(no plugin: 0 to 3 of 3 on `mcp-ready` across runs, so it is noisy; near
zero on the design cases). With the graders corrected on 2026-10-18, `design-accept-gate` scored 0.90
with the plugin (0.90 in each of three runs) and 0.17 without, and
`design-accept-gate-unnamed` 0.83 with and 0.00 without; before the
corrections the plugin arm had read 0.51 to 0.59 against the same skills,
which is what the corrections were for. `voice` still failed most votes with
the plugin after the one first-person phrase the evidence showed, the feature
spec's own section title, was renamed; a run whose text holds no
first-person word at all, checked three ways, still lost two votes in
three: a fresh judge passing it three times found the only hooks to be
the agent naming itself in the third person ("This session can read but
cannot write files") and the identifier `my_role` in a code span. The
builds keep the rule; the grader did not measure it. The grader is out
of the three cases since 2026-10-18 (the schema allows no zero weight,
and a with-only grader is still scored in a plugin-only run); its text
is in git at 0aef738. A replacement is either a `regex` grader with
`match: not_contains` over prose lines, or an `llm` grader whose pronoun
list is the definition and whose quote must contain one of the words.
`lists-scenarios` failed every vote until the build's
report spec said that the saved feature spec holds every scenario; it
passes since. The design cases, three runs per arm on
2026-10-11: `design-accept-gate` 0.90 with the plugin, 0.00 without,
under the prototype-first flow (assumptions, one feature built and
reviewed running); the rest under the flow an hour earlier, which asked
first: `design-skip-gate` 1.00 and 0.33; `design-look-triage` 0.87 and
0.33; `design-look-board` 0.78 and 0.44; `design-ready-for-both` 0.71
and 0.00; `design-roles` 0.60 and 0.33. On the accept gate the plugin's
gain is the assumptions said up front, the rule mapping and the review
placed on the running app, in every run (measured before the whole
prototype replaced one feature first). `narrates-objects` has since
passed 3 of 3 with the plugin on three runs of the case. Plain
Claude also asks before it builds in a planning session, so
`waits-for-acceptance` guards against a regression more than it shows
a gain. An earlier wording of that
grader asked for a stop after the API and feature files, a moment a
planning session never reaches, and failed runs that had stopped at the
features; it scored 0.53 with the plugin before the rewording.

`tools/run-evals.sh` copies the skills into its wrapper rather than
linking them (a run may read inside the plugin under test, judged by the
real path; through a link every reference read was denied and the
design cases measured the SKILL.md text alone), leaves the
leftover-process hook out of the wrapper (it reports this machine's dev
processes, which is not the skills), and passes `--judge-model sonnet`
unless you pass a judge yourself: Haiku failed designs that plainly met a rubric. Each
LLM grader asks the judge to quote the sentence it relied on. A check for
something that sits late in a long design (`light-dark`, `demo-data`) is
a `regex` grader: a judge failed designs that plainly had those
sections, likely because it doesn't see the whole of a long message.

`tool_used: Skill` graders show which skills loaded; the runner doesn't
score them in the with/without comparison, so every behavior that counts
has its own scored grader.

## Run

```sh
tools/run-evals.sh                        # every case, 3 runs per arm
tools/run-evals.sh --tag routing --runs 1 # a quick pass
tools/run-evals.sh --case design-ready-for-both
tools/run-evals.sh --smoke --case route-mcp  # 1 run, no ablation, Haiku judging
tools/run-evals.sh --fresh --case route-mcp  # run even when a result is cached
```

**Smoke mode.** `--smoke` is one run per case, `--ablation none` and a
Haiku judge (a flag you give yourself wins): a quick, cheap read on
whether a change broke a case, not a score to quote. The full run
stays three runs per arm with Sonnet judging. `tools/check.sh
--run-evals` runs the behavior stage with `--smoke` unless given
`--full-evals`.

**The result cache.** Before a case runs, the script hashes what can
change its result: every file in the case's directory (prompt, graders,
fixture), each skill its `tool: Skill` graders name with its
`references/` (python's with build's, which reads them),
`hooks-handlers/remind.sh`, the templates' `AGENTS.md`, and the flags
that change a score (`--runs`, `--ablation`, `--judge-model`,
`--model`, `--scaffold`, `--mocks`, `--allow-tools`). When a result
under `evals/results/` has that key, the script prints it and skips the
run (seconds, no model calls); `--fresh` runs it anyway. Each result
directory keeps its keys in `cache-keys.json`, written only for cases
whose every run finished without an error. A selection that is partly
cached runs the rest one case at a time. What the key leaves out: the
Claude Code version and the session's default model; pass `--model`,
or `--fresh` after an upgrade. `tools/evals_cache.py` holds the key.

**The spread.** After a run, and for a cached case, each grader's votes
are printed per run (`PPF`: three judges, two passed), with each run's
score and their range. A case whose runs range over 0.18 on their own
cannot tell 0.73 from 0.79: that gap is noise, not a regression.

The script wraps the working tree as a plugin (the copies of the
skills and the hooks need a plugin of their own; the mods are not under
eval, and every run is a read-only planning session, so the feature skill's red-then-green loop, the schema
guard and the run, deploy and report skills have no eval yet) and copies
results into `evals/results/` (gitignored).
The `workflow-*` cases start from a fixture (`scaffold_script`), which
the runner skips without `--scaffold`, so the script adds `--scaffold`
whenever a selected case has one, unless you pass `--scaffold` or
`--no-scaffold` yourself.
Each run is a full Claude session on your credentials; the default model
is your session's. Add `--max-cost-usd <n>` to cap a run.

## Add a case

`claude plugin eval init --bare <name>` inside a wrapper, or copy a case
here: `prompt.md` (front matter: `runs`, `max_turns`, `timeout_seconds`,
`allowed_tools`, `append_system_prompt`; quote any value with a colon)
and one file per grader in `graders/`. Reference:
https://code.claude.com/docs/en/plugin-evals.md

The planning-only cases squeeze a build into one final message, so they
judge the proposed model's content, not the rhythm of a real session.
`welcome` reads the whole session (`target: trace`); an `llm` judge
sees only the first and last 12 messages. The rhythm, a report at each milestone and
quiet between them, is read from a real session's transcript with
`tools/check-transcript.py <project dir or session.jsonl>`.
