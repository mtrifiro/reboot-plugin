---
name: build
description: The shared design-and-build flow every Reboot app with a frontend follows, reached from the app, mcp-ui and web-app skills (use it through one of them, with that front-door skill open), design phase, state model assessment, the build steps in dependency order (API definition → project shell → servicer → authorizers → frontend → tests → run) and the update flow for an existing app.
argument-hint: [<app-description>]
allowed-tools: Bash, Read, Write, Glob, Grep, Edit, AskUserQuestion
---

# build: Design and Build a Reboot App

> **Version notices:** if `rbt` reports a version mismatch or a newer
> Reboot, follow the [upgrade skill](../upgrade/SKILL.md).

The build flow for every Reboot app with a frontend, reached from a
**front-door skill**: [`mcp-ui`](../mcp-ui/SKILL.md) (an MCP host such
as ChatGPT or Claude), [`web-app`](../web-app/SKILL.md) (a standalone
browser SPA), or both. Keep the front-door skill open: it holds that
front door's concepts, project layout and each step's Reboot guides
under **"Which References to Read, and When"**. Differences are marked inline (`mcp-ui: … / web-app: …`); a
dual-frontend app does both. Backend-only work starts from the
[`python` skill](../python/SKILL.md).

**How the build talks: a report at each milestone, a step line between.**
The user reads the build in complete reports, each written for a reader
who saw nothing else: the welcome (`app` skill), one at each of the
four milestones below and the review at the handoff (Step 7). Between
them, never commentary such as "Now the stubs with their real
authorizers". Each step gets one step line in the
band's form, "**Reboot Design** · Writing who may call each method":
the Flywheel stage, then the work in the user's terms, never step,
stub, servicer or reference. It goes to `reboot-now Writing who may
call each method`, plain words, no quotes, an apostrophe always ’, and
may also be said in the chat in that form. Other lines between reports:
the scope questions, the brief after them (Design Phase, item 0), a
question only the user can answer, and one sentence when a step runs
past ten minutes, saying what takes the time. Never the
first person: a sentence that starts with I is rewritten before it is
sent. The model is proposed until the user accepts it at the review,
never "settled". A page or a question is said from the app's side,
"the guest's reservations", never "my reservations".

The sentences, so a newcomer understands on one reading: the first
sentence about an object says why it exists, the harm it prevents or
the job it does, with the object as its subject; what it holds comes
after. Each sentence under about twenty words, one idea, an active
verb. The user's own nouns, and Reboot's terms (domain object, state
type, writer, transaction, authorizer, scenario), each said in a few
words the first time. Never "actor" to the user, though the references
use it: it is a domain object. Facts stated directly, no hedging, no
praise. No em or en dashes, semicolons or parentheses, no closing
sentence that sums up; a report is short headings, a table and lists,
and none of: crucial, essential, vital, key, robust, seamless,
leverage, delve, empower, comprehensive, pivotal.

A new build whose first words to the user were not the `app` skill's
welcome says it now, with its examples from the brief, before anything else.

**The reports' frame.** Each milestone report and the review, and
the brief in part (Design Phase, item 0), stand apart from the work
around them: a horizontal rule (`---`), a `#` title in title case, an
intro of one or two sentences saying what the report is and what the
user does with it, the body, what comes next and why, **Evidence so
far**, a closing note in italics, and a second rule. Evidence so far lists what this milestone proved, each a
fact with its count or date and the file that holds it: "6 feature
files, 42 scenarios, in `tests/`. None has run yet." The review
gathers every report's evidence, each line linked to its report. Sections
inside take `###`, so the title stands well above them. The note
says what the report is, where it is kept and where the whole design
is: "*This is the domain-model report, saved as
`design/reports/2-domain-model.md`. The whole design, kept current, is
`design/design.md`.*" The build sends it in the chat first, as
visible text, then saves the same text, without the rules, to that
file, the feature spec with every scenario. A report only saved has not
been given. Each title names the Reboot Flywheel stage it belongs to,
the words the progress band uses. Titles and files: Reboot Design · The Brief (`1-brief.md`),
Reboot Design · Proposed Domain Model (`2-domain-model.md`), Reboot
Design · Feature Spec (`3-feature-spec.md`), Reboot Design · The Prototype Is
Built (`4-built.md`), Reboot Prove · The Full Feature Suite
(`5-full-suite.md`), Reboot Design · Your Review (`6-review.md`), which
ends Design and carries Prove's evidence. A first build designs through
its running prototype. A later feature's reports continue the numbering,
`7-feature-spec-<feature>.md`.

**The milestone reports.** Each intro opens with its milestone in one
plain sentence.

**1. The app has a domain model**, once Step 1 has written the API
file. It opens "The app has a proposed domain
model." and holds, under `###` headings:

1. **The map**, a table with one row per object, in the user's nouns.
   Its columns are the three design questions: what the objects are,
   what each can do, and who may call it:

   | Object, and the rules it owns | What it can do | Who may call it |
   | --- | --- | --- |
   | `Suite`, one of the 23: one stay per night | `hold`, a writer | only the app, when a stay is booked |
   | `Stay`, a guest's visit: every night or none | `book`, a transaction; `request`, a writer | the guest; the butler reads |

2. **The objects**, one short paragraph each: why it is its own object,
   the rules it owns, its methods with their kinds and callers, and the
   principle behind each choice, said once in Reboot's terms. The model
   to imitate, a hotel:

   > **Suites and stays.** The 23 suites are a fixed list on the hotel,
   > one object each: a suite is the thing that is occupied, so it owns
   > the rule that it hosts one stay per night, and its `hold` is a
   > writer, called only by the app when a stay is booked. A stay is the
   > guest's visit, its nights, its suite and its services, and is its own
   > object because it grows through the visit and is what the butler
   > reads: `book` is a transaction, because it holds every night or none;
   > `request` is a writer the guest calls on their own stay; the butler's
   > `requests` is a reader over every stay. The spa has capacity, so it
   > owns the rule that a slot takes one guest; dinner seatings the same.
   > Set aside: a calendar on each suite, which would grow without bound,
   > and a single hotel object holding every stay, which would serialize
   > every booking behind every other.

3. **Roles**: who signs in and what each role may do.
4. **Set aside**: each alternative not taken, with its reason.
5. **Assumed**, open to change at the review.
6. **Pages and the look**, a line each: the primary view and what it
   lets someone do, the accent and its source. The design has the rest.

**2. The app has a feature spec**, right after the domain-model report,
once every feature file is written and matches the model, before the
project shell. It opens "The app has a feature spec." with the counts,
then one line per feature: its name and its rules, the promises the user
corrects here ("**Booking**: no room is sold twice for a night · a
cancelled stay gives its nights back"). No scenarios in the chat, but
**Assumed, for you to correct** names each that encodes a guess. The
report says that its saved copy holds every scenario in plain English,
each as "A second guest asks for a booked room: refused, the first stay
unchanged", as the chat says.
Its next steps say what happens before any code and why: the project
shell is set up, then every scenario runs against empty methods and
fails, since a scenario that passed before the code existed would check
nothing; the next report gives the count that failed. Then, once the
prototype runs, the review, where the user accepts the model and the
feature files, changes them, or builds on.

**3. The app has been built**, the first time every method has its
code, the authorizers say who may call each, and the pages render. It
says every scenario ran red before the code (Step 2a), marks the
build's biggest transition, from proposal to running code, and opens
"The app has been built." It holds what changed (each method has its
body, the callers are enforced, the app serves its pages at its
address), what to open (the app, and **the Reboot developer
dashboard**, by that name and at its address: its Call Graph shows
which method calls which, its Models page each object's state and
methods), and anything not yet working and why.

**4. The app is being tested with the full feature suite**, as Step 6
starts. It opens "The app is being tested with the full feature suite."
and says what runs and why: every scenario of every feature, so each
rule is proven in code, a count per feature; then the pages in a
browser as each role would use them, because a passing scenario proves
a rule, not that a person can reach it; then the look, light and dark,
desktop and phone. The results come in the review.

The flow is the **Reboot Flywheel**'s first two stages
([`references/flywheel.md`](references/flywheel.md)): **Design** runs
through Step 1 and ends when the user accepts the domain model and the
feature files ("Accept the Design"); **Prove** is Steps 2 to 7, building
to that accepted design. A first build's Design runs through the
running prototype, Steps 2 to 5, since its review is the acceptance;
its Prove is the red run and Step 6. A change that alters the design goes back
through the acceptance.

<!-- generated:start catalog skill=build -->
**Lookups**
- `references/evidence.md`: Evidence for Merge and Promote
- `references/flywheel.md`: The Reboot Flywheel
<!-- generated:end -->

## Reading References

Everything read is re-sent every later turn:

- Read each reference **once**, at the step that needs it.
- **A step's whole list at once**: one Read per reference, all of them
  in a single turn as parallel calls. `cat`-ing several into one call
  can exceed the output limit and be cut off unseen.
- Skip a reading-list line ending *only when …* unless it holds.
- **A reference is read silently.** What it decides shows in a
  milestone report or the handoff, never as a line after reading it.

### Never Read Generated or Installed Source in the Main Thread

`*_rbt.py`, `*_rbt_react.ts`, `site-packages/`, `node_modules/` and
codegen templates run to tens of thousands of lines. Use the references
instead:

- React client: `python/references/react-generated-client.md` (web-app
  also `web-app/references/react-client.md`). Never open
  `frontend/api/**` or `web/src/api/**/*_rbt_react.ts` to check a call.
- Servicer signatures: `python/references/api-methods.md`; other backend
  shapes: the rest of `python/references/`.
- A scenario failing for a seemingly framework reason:
  `python/references/patterns-idempotency.md` and
  `patterns-common-gotchas.md` before `site-packages`.

Uncovered? Bound the output: `grep -n … | head -40` or
`sed -n '<start>,<end>p'` over a known range, never a whole generated
file or an unbounded recursive grep.

## Settle the Design, Then Build

**Settle the design before code**: wrong entities, field types or
method types mean regenerating a dozen or more files.

### Design Phase

One round of scope questions comes first, then the first prototype:
design the whole app within that scope, build it complete, each object
and decision said in the domain-model report, and review it running.
From there design is a conversation in slices, one feature at a time
(item 1). "Just build it", said up front, skips the questions and the
reviews' waits.

0. **Scope first, in one round.** Before any design, ask what the
   brief leaves open with AskUserQuestion, at most four questions, each
   with two to four options, the simplest first and marked
   Recommended: which parts of the domain the first version covers
   (multi-select, in the user's nouns: reservations, housekeeping,
   rates); who uses it and in which roles; what it must never get wrong
   (multi-select, each option a rule); and how people move things, asked
   only when the primary view is positional (a board, a timeline, a floor plan), its
   main action changes an item's position, and that action is frequent:
   drag recommended, with the panel kept for the keyboard. Not asked
   for a phone-first app, a move that needs extra fields, or a rare or
   costly move. A question the brief already answers is skipped.
   Nothing is asked after this round. With no one to answer, take the
   recommended options and say so. The
   answers go into `design/design.md` under "Scope", the rest under
   "Assumed" (defaults: the web app, the `Development()` sign-in).
   Local data is seed data, reset when the model changes, never asked.
   Then the brief, everything the first version is understood to hold,
   in the user's nouns, so a wrong guess is caught before the model:

   > ---
   > # Reboot Design · The Brief
   > This brief restates what the first version will hold, so a wrong
   > guess is caught before the model is drawn. A proposed model is
   > being built from it. Its objects include rooms, stays, the nights
   > each room is held, and guest requests.
   > - **Covers:** reservations, from booking to check-out.
   >   Housekeeping, as each room moves from dirty to inspected. Guest
   >   requests, from asked to done.
   > - **Who uses it:** guests book a stay and ask for things during
   >   it. Staff sign in with one role, see every room and stay, and
   >   work the requests.
   > - **Never wrong:** a room is never booked twice for one night. A
   >   request is handled by one person at a time.
   > - **Assumed:** a web app, development sign-in, sample data seeded
   >   only in development that resets when the model changes.
   > - **Left for later:** rates, payments, more staff roles.
   > ---

   Each line says what the user will see and do, a sentence or two,
   not a list of nouns. The brief is the frame's rules, title, intro
   and body only, with no next steps, Evidence or note. A line the user
   did not answer says it was assumed. Nothing is said between the
   brief and the domain-model report.
1. **Rules first, then the model, then the scenarios.** Write every
   feature's `@wip` file from the scope with its name, purpose and
   rules only ([`feature` skill](../feature/SKILL.md), Step 2, the
   feature before its scenarios). The rules decide the model (items 3
   and 4, Step 1): "every night or none" makes booking a transaction.
   Once the API file is written, each file gets its scenarios in the
   built-in steps, against that model (its Step 2a is this flow's).
   Each object and decision, with what it buys or costs and the choice
   set aside ("`Night` rather than a calendar on `Room`: a room's
   calendar grows without bound"), goes into the domain-model report,
   not into lines as it is made; the decisions log keeps them (Step 2,
   item 5). After the review, each later feature follows the feature
   skill's Step 1:
   agree it in plain English, show its slice of the model as rows
   under the review table, build it, hand it off, ask what comes next.
2. **Implement the brief literally**: the interactions the user
   described, not a pattern common on sites like this. A deviation
   (an extra confirm step, a staging area, batching) is listed with
   its reason and asked first.
3. Run the State Model Assessment below.
4. State the design:
   - Application types: state shape (fields, types, tags).
   - Method map, one line per method: its kind (Reader, Writer,
     Transaction, Workflow) and its AI role (a tool, a `UI()` view, or
     human-only), even when the MCP UI comes later.
   - Auth per method: anonymous, signed-in, owner only, app-internal,
     or by role. Roles (front desk and housekeeping, editors and
     readers) are named with the methods each may call, live on one
     roster actor and are checked by a custom predicate
     (`python/references/auth-custom-predicates.md`); staff who sign
     in with roles follow `python/references/auth-roles.md`.
   - History: for each rule someone will later have to explain (an
     approval, a refund, anything that waits on a person or a
     provider), the events the owning state records: who, when, which
     step, the provider's reference. The runtime keeps no history the
     design doesn't name. Events go on the short-lived entity they
     explain, or in an `OrderedMap` or per-day actor, never on a
     singleton that lives as long as the app, since every write
     re-serializes the whole list
     (`python/references/state-collections.md`, Scales as).
   - Demo data: a believable dev dataset (a dozen rooms on three
     floors, not one), seeded only under `rbt dev`, so every view has
     something to show; a spatial domain seeds its geometry and checks
     non-overlap in code (`python/references/lifecycle-initialize-hook.md`,
     "Demo data").
   - Ready for both front doors: a `User` type, and a `description=`
     on every method, written for the AI. A description can't be
     edited once deployed; `mcp=` can
     (`python/references/api-schema-evolution.md`).
   - The look, highly visual and interactive unless the user asks for
     plain: the five-line brief (who and on what screen, the task,
     the primary view's question, the accent from the house palette,
     or the user's brand, with its real source, the type) and the primary
     view for the task (`web-app/references/ui-design.md`, 01 to 02).
     Light and dark both designed; web-app: a toggle in the first
     build; mcp-ui: the host's theme (`mcp-ui/references/ui-design.md`).
   - mcp-ui: the `User` type and its methods, which methods get
     `UI()`, the AI's tool surface, about three example prompts, most
     ending on a turn that renders a `UI()`.
   - web-app: the pages and the methods each calls.
5. Write **the design**, `design/design.md`, the one document the
   user reads for the whole app, kept current. In order: purpose and
   scope; the map and each object with its why; the rules by feature;
   the pages and the look; assumed, left for later, set aside; status,
   proposed or accepted on a date. Each section links its detail
   (`api/`, `tests/*.feature`, `design/review.md`, `decisions.md`).
6. **Following naming decisions.** When the user picks an option, that
   pick is final. A later side-question ("should it be X?") is a
   question to answer, not a new decision. Keep the pick unless the
   user clearly replaces it. When an instruction is unclear ("go with
   day" when no option is called just "day"), ask one short question.
   Never guess and act. After a rename, confirm the final name in one
   line and say what it touched.
Updates start with the design too (Update Flow).

### Writing the Design for a Human Reader

The reader hasn't read the skill files; make the design stand alone:

- **No skill-internal terms.** `Shape A` / `Shape B` / `Shape C` → the
  structure (`list[Sub]` of inline sub-records, `list[str]` of foreign
  state IDs, `OrderedMap` of foreign state IDs). "Non-state `Model`" →
  "a sub-record with no identity of its own". Drop citations like
  `Gotcha #N`, `state-collections.md`, `api-pydantic.md`, `gotchas.md`;
  explain the rule inline if it matters. `factory=True`,
  `Field(tag=N)` and raw pydantic spellings only when the spelling is
  the decision.
- **Every choice gets what + why**: the structure, method type or
  route, plus a one-clause domain reason ("grows without bound, so it
  paginates"; "logged-in users only, because the document is
  per-account"). A precise type name is fine when paired with that
  reason; the rule is no bare jargon.

> GOOD: `people_index_id: str`, points to an OrderedMap that holds
> this user's Persons. An OrderedMap (rather than an inline list)
> because a PRM grows without bound and the UI will paginate / sort by
> recency. BAD: the same field as "ID of an OrderedMap actor (Shape C
> from state-collections.md, unbounded)".

## State Model Assessment

1. **Application types: decompose aggressively.** Every entity the
   user adds, edits, lists or finds over time is its own `Type` with
   its own state, even when each user has few. One parent holding
   `list[Person]` flattens N actors, blocks per-entity auth and methods
   and forces a rewrite as it grows. A collection synced from an
   external system is unbounded by definition. Items one action must
   change all or none ("hold these 4 seats") stay inline on one actor,
   the lock (`python/references/state-collections.md`, Step 1 and its
   counter-test).
2. **`User`: always.** The MCP front door and the owner of per-user
   state in the web app; creation routes through it in both. It holds
   identity and the IDs of what it owns; auth, persona, engine config
   and caches are their own Types
   (`python/references/state-actor-decomposition.md`).
3. **Container shape per collection.** The parent stores references,
   not objects: `list[Model]` for bounded sub-records with no identity,
   `list[str]` of IDs for a bounded entity collection read whole,
   `OrderedMap` for anything unbounded, paginated or externally
   synced. A cap added to make a collection bounded proves it unbounded
   (`state-collections.md`, Step 2).
4. **Creation.** A `Transaction` on the owner calls
   `<Type>.create(context)` and registers the ID in the owner's
   container; the type's constructor is a `create` Writer with
   `factory=True`.
5. **State shape.** Every field has `Field(tag=N)`, a zero-value
   default and `description=`; a nested `Model` owned 1:1 is
   `Optional[X] = Field(tag=N, default=None)`, hydrated in `create`
   (`python/references/api-pydantic.md`; mcp-ui also
   `mcp-ui/references/api-state-shapes.md`).
6. **Method type.** `Reader`: read-only. `Writer`: one state.
   `Transaction`: more than one state instance. `Workflow`: long-running
   control flow and every external-service call.
7. **Identity.** A singleton created in `initialize`, or many with
   their own IDs?
8. **Stdlib before your own types.** `Queue`, `OrderedMap`, `Presence`,
   `Topic`, `Item`, `OAuthTokenManager`, `Ciphertext`: never a `Model`
   with one of those names. Each is registered in
   `servicers/registry.py` with its `servicers()` and `_library()`
   (`python/references/lifecycle-application-entry.md`).
9. **Backend LLM calls** use `reboot.agents.pydantic_ai.Agent`, never a
   raw provider SDK or a bare `pydantic_ai.Agent`, which re-bills on
   every replay (`python/references/agent-pydantic-ai.md`).
10. **Front-door surface.** mcp-ui: `mcp=Tool()` or `mcp=None` per
    method; a `UI()` on the entity's own `Type` when the AI passes its
    ID, on `User` when it is about the user (mcp-ui skill, "UI
    Placement"). web-app: the pages and the methods each calls.

### Naming domain objects

- Name each state type for what it holds and what it is for, in the
  domain's own words. Never name it after its id or key: `GateDay`,
  keyed by gate plus date, says how it is looked up; `GateSchedule`,
  one gate's schedule for one day, its flights and closures and the
  rule that no two flights overlap, says what it is.
- Before showing the design, test every name: would a gate controller
  know what it holds without being told? One that makes sense only
  once its id is explained, or is named after its key or time period
  (`Day` for a day's list of flights), is flagged and a better name
  proposed.
- Propose names before writing the API; renaming later touches the
  API, servicers, feature files and generated code.

### When Correct Decomposition Fights the UI

One hook on one actor tempts a flattened `list[Item]`. The data model
wins: one actor per item, an `OrderedMap` index on the parent, and a
composing reader on the parent that ranges one page of IDs, reads each
item and returns hydrated items with a `next_cursor`; the page
subscribes to it. mcp-ui: `mcp-ui/references/react-app-tsx.md`;
web-app: `python/references/patterns-cross-actor-reads.md`.

## Step-by-Step Build Flow

**Run all commands from the application directory**; before each step,
read its front-door Reboot guides. The design, the feature files and the
API file are written into the bare folder; the template arrives at Step
2, after them.

**The first prototype is the whole design, built straight through and
reported at each milestone** (How the build talks); the steps between
are quiet. Steps 1 to 7 build every feature file's model, methods,
pages or tools and scenarios. The first prototype skips the screenshot
pass and page timing (Step 5); they come with the first update.

**Teach in the reports, design first.** The first build is the user's
first look at Reboot, and the design is what it teaches most: in the
domain-model report, each object's paragraph names the design question
its choices answer and the principle behind them, as the hotel model
above does. Reboot's terms are defined once there: the domain model is
made of domain objects; each is defined by its state, what it holds,
and its methods, what it can do, and runs them one at a time; a
reader, writer, transaction or workflow is what a method may touch; an
authorizer is who may call it; a scenario is a rule in English the
suite runs. The review adds the dev loop, the dashboard and
`rbt inspect`. A term the user asks about gets the reference's answer,
in their words.

**Once every method has its code, start the developer dashboard**,
before the built report: its Call Graph is then complete, empty if
opened earlier. From the project root, in its own background shell,
`uv run rbt dashboard`: it serves on the port `.rbtrc` names
(`dashboard --port=`) and prints its URL at once, so wait for
`curl -sf -o /dev/null --max-time 2 http://127.0.0.1:<port>/` to answer
before naming it. If the port answers before the start, check whose it
is (`pgrep -fl "rbt dashboard"`, then `lsof -a -d cwd -p <pid>`): this
session's, use it; an earlier session's from this root, stop it
(`kill -INT <pid>`), start fresh and run `uv run rbt generate` once so
it draws the calls; another project's, start this one with
`--port=<other>` and give `rbt dev run` the same `--dashboard-port`.
Open it once, best-effort (`"$BROWSER" <url> || xdg-open <url> ||
python3 -m webbrowser <url>`), never again on reloads or restarts, and
leave it running all session. Say nothing in the chat:
`reboot-now Starting the Reboot developer dashboard` for the band, and
the built report names it and what it shows. If it fails (the Envoy
check finds neither Docker nor an `envoy` executable), say so in a
sentence and keep building; a wrong Call Graph, stale Models or a held
port later: `dashboard/references/known-issues.md`. Outside a build, or
for a project with no scaffold, the
[`dashboard` skill](../dashboard/SKILL.md) does the whole of this.

### Step 1: API definition

Read "How Reboot defines objects and methods". Name the project
once, in the design: kebab-case `<project>` (`todo-list`) and snake_case
`<app>` (`todo_list`), the API package and module; `<app>` also names
the `.mypy.ini` ignore stanza (`[mypy-<app>.v1.<app>_rbt]`), imports and
test module, so fix it before step 2. Write `api/<app>/v1/<app>.py`:
every `Field` with a tag, zero-value default and `description=`; every
method with `description=` and an explicit `mcp=` (required on all four
factories).
- mcp-ui: `mcp=Tool()` on what the AI calls, `mcp=None` otherwise;
  `UI()` methods per the design.
- web-app: `mcp=None` everywhere and no `UI()` until an MCP UI is
  added; descriptions are already written for the AI.

The domain-model report names each state type and method; a later
change to one says so, one line each. Then each feature's scenarios
(Design Phase, item 1).

### Accept the Design

For the first prototype this is the handoff (Step 7): the user reviews
the architecture, the rules and the feature set on the running app,
the assumptions beside it. For every later feature it comes before the
implementation, once the feature's slice is on screen. The first time,
open with the prototype card (Step 7) and the **review table**, one
row per rule, in the design's words:

| State type | State ID | Rule | Method | Kind | Who may call | Scenario |
| --- | --- | --- | --- | --- | --- | --- |
| `Room` | hotel and room number | booked at most once per night | `book` | Writer | the app itself (from `Reservation.create`) | "A second guest requests a booked room" |

Every rule in a feature file gets a row; a rule with no owner, method
or scenario is a gap to name, not to fill silently. List the feature
files by path and the assumptions as made, and point at the
dashboard's Models and Features pages. Under the table, **Beyond the
brief**: one line per interaction, rule or status the design adds to
or changes from the brief, with its reason; `design/review.md` records
the answer to each. Beside it, the five-line brief and, with no brand
supplied, the offer of the house default or a brand or site to read.
Then the ask, in one line (Step 7).

**After the review.** A change goes back to its slice, the feature
skill or the design, then here again; a changed assumption is rebuilt
into the prototype before the next feature. A later feature waits for
the user's agreement unless they said up front to build on, and then
the record says which slices were not accepted.

Once accepted, the repository records and commits it (Step 2, item
5); that commit is the base every later model diff measures from.

### Step 2: Project shell

Read "How a Reboot project is set up". Copy `templates/<front-door>/`
with its `copy.sh`, never retyping a scaffold file from memory
(`<plugin>` is the plugin root, the directory holding `bin/rbt`):

```sh
<plugin>/skills/build/templates/copy.sh --merge <mcp-ui|web-app|both> . <project> <app> "<Title>"
```

`--merge` fills the placeholders, renames paths, keeps every file the
project already has (step 1's API file, a `CLAUDE.md`), and gives the
project ports and an accent of its own. The sample servicer, feature,
test module and UI are replaced in steps 3, 5 and 6; a dual-frontend
app copies `templates/both/`. The scaffold's own files are never
edited: `.python-version`, `.gitignore`, `CLAUDE.md`,
`tests/run_progress.py`, `tests/conftest.py`, `tests/last_run.py`,
`tests/feature_lint.py`, `tests/step_order.py`,
`tests/harness_hygiene.py`, `tests/model_diff_test.py`,
`scripts/test.sh`, `scripts/deploy.sh`, `scripts/api_removals.py`,
`scripts/model_diff.py`, `scripts/prove_comment.py`,
`scripts/api_lint.py`, `scripts/placeholder.py`, `scripts/accent.py`
(run it to change the accent), `scripts/doctor.sh`,
`.githooks/pre-push`, `.github/workflows/prove.yml`; mcp-ui:
`frontend/vite.config.ts` is copied exactly. What every file is for,
and when the others change:
[`templates/README.md`](templates/README.md), read when a file's job is
in question and for the handoff's tour (Step 7). Then:

1. `uv sync`.
2. `uv run rbt generate`. Don't read the output; the servicer signature
   is in `python/references/api-methods.md` ("The Servicer Signature
   Each Declaration Obliges").
3. Adapt `backend/src/main.py`
   (`python/references/lifecycle-application-entry.md`): servicer
   classes (not instances) and stdlib libraries go in
   `backend/src/servicers/registry.py`, which `main.py` and the test
   module both take; then `initialize`, `oauth=`
   (Step 4). mcp-ui: also `backend/src/example_prompts.py` →
   `Application(example_prompts=...)` (`mcp-ui/references/project-shell.md`).
4. `AGENTS.md` is the project's map for a coding agent, and `CLAUDE.md`
   is one line, `@AGENTS.md`. `--merge` keeps a `CLAUDE.md` the project
   already had: move its content into `AGENTS.md` and leave
   `@AGENTS.md` as its only line. Keep `AGENTS.md` current as you go:
   each new state type, UI, route or script adds its row.
5. **Record the design.** `design/design.md` is the design as assumed
   (Design Phase, item 5). Write `design/review.md` (the review table,
   the feature files by path) and the first entry in
   `design/decisions.md` (below), and commit `api/`, `tests/*.feature`
   and `design/` with the scaffold as `Design assumed: <title>`, the
   project's first commit. When the user accepts at the first handoff
   (Step 7), run `python3 scripts/model_diff.py --accept` (it writes
   `design/accepted.json`), add the entry, and commit them with `api/`
   and the feature files as `Design accepted: <title>`: that commit is
   the base every later
   `model_diff.py` measures from, and what the pull request and the
   release record mean by "accepted". Built without stopping, the
   record stays marked not accepted.

`design/decisions.md` keeps why the design is what it is after the
conversation that settled it is gone. Each acceptance appends one
entry, newest last; no entry is edited or removed, so a later change
that overturns one adds its own entry naming it.

```markdown
## 2026-10-10: Design accepted: Front desk

- **Decided:** each Room is its own state, keyed by hotel and room
  number; `book` is a Writer on Room.
- **Why:** a room is booked at most once per night, and one Room's
  writer is the lock that keeps it so.
- **Set aside:** rooms as a list on Hotel: every booking would lock
  the whole hotel.
- **The user's words:** "housekeeping never sees guest names."
- **Replaces:** nothing (first design).
```

One **Decided** and **Why** pair per choice the user would need
explained later: a state type, a container, a method type, who may
call, the primary view, a deviation from the brief. **Set aside** only
for alternatives raised. **The user's words** quoted, or "accepted
without comment". **Replaces** names the entries overturned, by
heading, or "nothing". A build without stopping gets its entry, headed
"Design not accepted: <title>". Before a change, read the log: a change
against an entry says so to the user first, naming the entry and its
why.

### Step 2a: Run the scenarios red

Before any servicer body: read "How Reboot decides who may call" (Step 4's
list), then declare every servicer class with each method raising
`NotImplementedError` and its real `authorizer()` (without one the
harness denies every call with `PermissionDenied` and the run proves
nothing; Step 4), register them in
`servicers/registry.py`, and run the design's scenarios
(`scripts/test.sh full`). Each must fail for the reason its own
words name, the [`feature` skill](../feature/SKILL.md)'s Step 2a; a
step not found or a fixture that never started proves nothing.
`scripts/model_diff.py` reports whether a run has happened since
acceptance, so the handoff shows it. Then Step 3, one servicer at a
time, each scenario going green.

### Step 3: Servicer

Read "How Reboot runs each method". Write one module per state type,
`backend/src/servicers/<type>.py`, each servicer registered once in
`servicers/registry.py`, the one list `main.py` and every test module
take. An `async def` per method, context type matching the factory.
Writers mutate one actor; cross-actor and external calls go in a
`Transaction` or `Workflow`. Seed in `initialize` per
`python/references/lifecycle-initialize-hook.md` (aliased, batched, sequential).
mcp-ui: `UserServicer` and `<X>.create(context)` in
`mcp-ui/references/servicer-patterns.md`.

### Step 4: Authorizers

Read "How Reboot decides who may call" (done at Step 2a). **Every servicer has
carried a real `authorizer()` since its stub; review each against the
rules below**: `rbt dev` only logs
`*** <Type>.<Method> IS MISSING AUTHORIZATION ***`, but the `Reboot()`
test harness, `rbt serve` and Reboot Cloud deny with `PermissionDenied`
(modes: `python/references/servicer-authorizer.md`).
`python3 scripts/model_diff.py HEAD` names any servicer still without one.

- **Identity**, same for both front doors:
  `Application(oauth=OAuth(provider=OAuthProviderByEnvironment(dev=Development(), prod=...)))`
  (`OAuth` from `reboot.aio.auth.oauth`, providers from
  `reboot.aio.auth.oauth_providers`). `Development()` is a real
  provider under `rbt dev`: a fake account picker with five identities
  (Alice, Ben, Carlos, Dani, Esi) issuing a verified, stable `dev-{hash}`
  `context.auth.user_id`; every other environment gets `prod`. Both arms
  are required and a selected `None` arm fails startup, so `prod=None`
  is fine until you pick a provider. Servicer code doesn't change
  between providers.
- **Rules** are production-shaped from day one:
  `allow_if(all=[state_id_is_user_id])` for one user's state;
  `has_verified_token` or custom predicates for shared state. A `User`
  servicer needs no `authorizer()` (its enforced default is
  production-worthy). Calls from `initialize`, `schedule()` and other
  servicers are app-internal with **no user identity**; list them first
  and add `is_app_internal`.
- **`allow()` only for genuinely public endpoints** (health checks,
  public sign-up or catalog reads); it survives into production, so
  never use it to quiet the dev warning or a failing test.
- **Pick the production provider before real users**: user IDs are
  namespaced per provider, so switching strands all user-keyed state.
  `Development` is dev-only; never launch on `Anonymous` to "upgrade
  later"; `Google` / `GitHub` give only a user id; `Auth0` when the app
  needs user management. Without `claims=[...]` the app gets an opaque
  user id only and `set_claims` is never called
  (`python/references/auth-claims.md`).
- **`allowed_origins`.** Outside `rbt dev run`, an app with `oauth=`
  won't start without explicit `OAuth(..., allowed_origins=[...])`:
  each cross-origin sign-in origin, or `[]` for same-origin only.
  `rbt dev run` auto-allows `http://localhost` and `http://127.0.0.1` on
  any port, hiding the gap until first deploy
  ([`deploy` skill](../deploy/SKILL.md)). mcp-ui with no browser SPA:
  `[]`. web-app: the SPA is cross-origin by construction (own port in
  dev, own host in prod); list its origin.
- **`token_verifier=`** is the escape hatch: an IdP no `oauth=`
  provider covers and you can't wrap as an `OAuthProvider` subclass (an
  enterprise SAML/OIDC broker), or custom token semantics. They compose:
  Reboot's verifier runs first; non-Reboot-minted tokens fall through
  to yours.

### Step 5: Frontend

Read "How the screens talk to Reboot".
1. The template brought the shell: mcp-ui: `frontend/`, one bundle per
   UI under `frontend/mcp/<name>/`; web-app: `web/`. Versions are pinned
   to what the plugin ships (`templates/README.md`, Versions); don't
   regenerate with `npm create vite@latest`.
2. `npm install` in `frontend/` or `web/`.
3. `uv run rbt generate` again: the React bindings need `node_modules`.
4. Write the UI from the references.
   mcp-ui: `UI()` bundles per `mcp-ui/references/react-app-tsx.md`;
   copy `vite.config.ts` exactly. web-app: provider, `VITE_REBOOT_URL`,
   sign-in and typed errors per `web-app/references/react-client.md`;
   accessible markup (paired labels, named buttons, captioned tables)
   from the start so scenarios can drive the page; the look per
   `web-app/references/ui-design.md`.
   Every page the browser opens has a favicon: the template's
   `index.html` ships a placeholder, the title's initial on the accent.
   Keep it, or swap in the brand's mark in its colors; never ship
   without one (the browser then asks for `/favicon.ico` and logs a
   404 on every page). An MCP UI needs none: the host frames it.
5. `npm run build` there (sanity check). web-app: start the app now
   with the [`run` skill](../run/SKILL.md) (Step 7 only hands it off),
   then, after the review, `uv run --with playwright python scripts/screenshots.py <routes>` saves every
   route at desktop and phone width, light and dark; open and check each
   against `ui-design.md` principles 03 to 09 and its Never list, fix
   what fails in one pass, then pin it with a look scenario per page.
6. **Responsive to the person, by Google's "good" thresholds**
   (Core Web Vitals, and RAIL for input):
   - **Loads:** a page's content, the data and not its skeleton, on
     screen within 2.5 s (LCP's threshold), and the layout steady as it
     arrives (CLS ≤ 0.1: skeletons shaped like the content).
   - **Input:** every click and keypress answered within 100 ms, the
     next frame ideally (RAIL; INP's threshold is 200 ms): the button
     shows its pending state at once, the result follows. Never block
     a handler on work the person didn't ask to wait for.

   After the review, time the loads on every route, cold and warm, against the local
   backend with the demo data. web-app: with the app running, on the
   production build, not Vite's dev server:

   ```sh
   (cd web && npx vite build --mode development --outDir dist-timing \
     && npx vite preview --outDir dist-timing --port 4273 --strictPort) &
   uv run --with playwright python scripts/page_timing.py <routes>
   ```

   (`--mode development`: the minified production bundle, reading
   `.env.development` so it calls the local backend.) Dual-frontend:
   `npm run build` in `frontend/`, then the script alone; the backend
   serves the build. It prints each route's worst content time, LCP
   and CLS and exits 1 over a threshold. The network is free locally,
   so a slow load is the bundle (split a route out with `lazy()`, no
   heavy library on the first screen) or, far more often, a reader the
   page waits on that does too much
   (`python/references/patterns-cross-actor-reads.md`: one fan-out
   deep, materialize on write). Fix what you can in one pass; name each
   route still over, with its numbers and cause, in the handoff; stop
   the preview (`pkill -f 'vite preview --outDir dist-timing'`). MCP
   UIs render inside the host, which no script times: hold them to the
   same thresholds by keeping each to one reader and a small bundle.

### Step 6: Tests

Read "How Reboot runs the scenarios". **Write and run every feature's scenarios
before handoff** (the first prototype's all; later, each feature's as
it is built), in the built-in steps of
`python/references/testing-features.md`:
- mcp-ui: every action the user should _do_ through the tool surface
  ("add an item and see it listed"), calling the methods the tools call.
- web-app: every UI action ("submit the form and see the result");
  click-through flows are web app scenarios per
  `python/references/testing-web-app.md` (needs `playwright`,
  `pytest-playwright`, `uv run playwright install chromium`).

- Every step names its caller; `"alice" is an authenticated user`
  exercises real authorizers.
- Register the **real** servicers; never subclass one to weaken its
  `authorizer()`.
- With `oauth=`, the fixture passes it as the template does:
  `OAuth(provider=OAuthProviderByEnvironment(dev=development,
  prod=development), allowed_origins=[])`, because the harness is
  neither `rbt dev run` nor `rbt serve`
  (`python/references/testing-project-setup.md`); keep a production
  `token_verifier=`.
- Seed per test, only what each scenario needs
  (`python/references/lifecycle-initialize-hook.md`); let factories make ids up.
- When a value depends on **who is calling**, assert it across every
  actor hop: shared state crosses an actor boundary, the caller does not.
- Tag what can't pass yet `@blocked` with its reason; leave `@wip` where
  work continues.

Run `scripts/test.sh full`, then `uv run mypy backend/ tests/` from the
project root (config: `python/references/lifecycle-project-setup.md`);
proceed only when every scenario passes (or is `@blocked`) and mypy is
green. Each scenario boots the app, so the suite takes minutes: run it
in the foreground with the tool's longest timeout (600000 ms in Claude
Code) and wait for the result; past about 40 scenarios, iterate one
area at a time (`scripts/test.sh <area>`) and run `full` once before
handoff. Never leave it in the background and end your turn: nothing
brings you back to report it. A run silent for several minutes is
stuck on a scenario; rerun with `-x -v` to name it. Point the user at the dashboard's Features page (web-app:
and the browser recordings).

### Step 7: Run

Follow the [`run` skill](../run/SKILL.md), the one start procedure;
never bare `rbt dev run` / `npm run dev`.
- mcp-ui: hand off the **setup wizard** at the backend root, not the
  `/mcp` URL; MCPJam launches on demand from it (mcp-ui skill, "Setup
  Wizard and MCPJam").
- web-app: check the page at the URL a person would type
  (`localhost`).

**Hand off** only after the final test run has finished, with the
prototype committed as `Prototype: <title>` (a deploy refuses a dirty
tree). The first time, this is the review ("Accept the Design"). Open
with the prototype card (below), then:

0. The design, `design/design.md`, first: the one place to read the
   whole app, marked accepted once the user accepts.
1. The app's URL (mcp-ui: the setup wizard's; web-app: the page's).
2. The result: scenarios passed, anything `@blocked` and why, mypy
   clean, each route's load against the thresholds (Step 5) with any
   still over and its cause.
3. The assumptions as made (Design Phase, item 0) and every deviation
   from the brief or the plan's own specs, with its reason (item 2);
   the first time, the review table, Beyond the brief and the look
   ("Accept the Design"), and the ask last.
4. The state types and methods as built, one line each (Step 1), when
   they changed after the design; and whether the design was accepted
   ("Accept the Design"), as `python3 scripts/model_diff.py` says. A
   pull request, when the developer wants one, has the body in
   [`references/evidence.md`](references/evidence.md); `prove.yml`
   posts the evidence on it.
5. `AGENTS.md` current (Step 2.4), and the `FINDINGS.md` items added;
   when there are any, offer the [`report` skill](../report/SKILL.md).
6. Unless the user asked for only one front door, the one-line offer of
   the other (`app` skill, "At handoff").
7. The map as built, and the project's folders, directory by
   directory with each one's job in the user's terms, from the table in
   `templates/README.md`: `api/` the objects and methods, `backend/src/`
   the code behind them, `tests/` the feature files and scenarios, the
   frontend directory the pages, `scripts/` and `deploy/` the commands
   and settings, `AGENTS.md` the project's map for a coding agent.
8. What to add next, proposed; the user picks.

**The prototype card.** The first time a project reaches a moment like
this, say where the work stands with a short card, in the user's own
nouns and two or three of their own rules; after that, the moment gets
one line ("11 of 12 pass; the merge needs the last one"). The stage's
name appears once, in a clause that says what it is for, never as a
label; no chapter numbers or links. The model below is the hotel; write
yours. A later handoff's card, for a feature, a fix or a deploy, is in
[`references/flywheel.md`](references/flywheel.md), "Stage cards".

> **The first prototype is running, for your review.** The app is up
> at http://localhost:9991; all 12 scenarios pass. It covers the scope
> you picked, so there is something real to review the
> architecture, the rules and the feature set on: `Room` owns "booked
> at most once per night", `Reservation.create` books every room or
> none and is called only by the app, guests sign in with the
> development picker, and local data is seed data. Each room is
> its own domain object and runs its methods one at a time, which is
> what makes the first rule hold. Anything the brief left out is a new
> feature, agreed and added one at a time. The look: the house
> default, an accent from its palette, since you named no brand; name one, or a
> site, and it gets read. Try the screens the way a guest would: this
> is the cheapest moment to change any of it. Take your time; the
> build waits for your go-ahead or your changes.

Tone, for this and any card written later:

- Never the first person: no I, me, my, we or us, in a card or in any
  line to the user. The subject is the app, the design, the build or
  the prototype ("the prototype is running", "the next feature
  follows"), and "you" is the user.
- Few and complete: the build speaks in the welcome, a report at each
  milestone (domain model, feature spec, built, full suite) and the
  review, with one branded step line between. Each is
  written for a reader who saw nothing else. The sentence rules and the
  proposed model's sections are at the head of the build skill ("How
  the build talks").
- Say what the user gains, not what the agent withholds: "the cheapest
  moment to change it", never "nothing is built until you accept". The
  wait is the agent's choice, never a condition on the user.
- The next stage is described when it happens, in the model diff's own
  words, never announced as a gate.
- Their nouns, two or three of their own rules, never the table
  restated. One clause of orientation; no stage labels in headers.

**The ask, in one line.** When a card stops for the user's call (the
design, the deploy), the ask is the card's last line, plain prose in
the user's nouns with the answers it takes: "Accept the design as it
stands, change it (say what), or build on without accepting." No
box, no menu.

## Update Flow

A feature after the review comes here one at a time: agreed, sliced,
built, run and handed off, before the next.

**Never leave the app broken.** Before a change that breaks it while
it runs (a non-additive API change, a removed type, an expunge, pages
rewritten across edits), stop it with the [`run`
skill](../run/SKILL.md), saying so in the step line: "**Reboot Prove** ·
The app is down while room types change". Start it once the
scenarios pass and its page loads.

1. Read `.rbtrc`, `design/design.md`, `design/decisions.md`, the API,
   servicers, `main.py` and the frontend entry. A change against a
   recorded decision names that entry and its why to the user first.
   Work on `main` or a branch as the developer chose
   ([`references/flywheel.md`](references/flywheel.md), "Where the work
   happens").
2. Assess state model changes; with persisted state or a deploy, follow
   `python/references/api-schema-evolution.md`.
3. Agree on the feature in English and write its `@wip` feature file
   before the API changes ([`feature` skill](../feature/SKILL.md)),
   then show the slice of the model it adds, as review-table rows.
4. Update the API (every new property with `description=`) →
   `uv run rbt generate`, and name each state type or method changed,
   one line each. `python3 scripts/model_diff.py`
   (from the accepted design, else `HEAD`) sends any design change
   through "Accept the Design" before step 5, `design/design.md`
   updated. Once accepted, the record as at Step 2.5: `design/review.md`
   rewritten, the decisions entry (its **Replaces** names the entries
   it overturns), `--accept`, and the commit "Design accepted: <what>".
   A new scenario under an existing rule, or a fix, stays in Prove.
5. Update servicer methods, and the authorizer of any servicer whose
   methods changed, as the accepted "Who may call" says. An authorizer
   change the accepted design didn't name is a design change: back to
   step 4's gate.
6. Update the frontend. mcp-ui: a new user-facing capability gets an
   example prompt in `backend/src/example_prompts.py`.
   web-app: components and routes, markup kept accessible; time each
   changed or new route against the thresholds (Step 5).
7. Update the scenarios (web-app: plus a web app scenario per
   click-through flow). Run `uv run mypy backend/ tests/` and
   `uv run pytest`; fix everything; ask before removing `@wip`.
8. If a file, command or rule changed, update `AGENTS.md` to match.
9. Start it (`run` skill); hand off once its page loads.
10. Close with the feature or fix card
    ([`references/flywheel.md`](references/flywheel.md), "Stage cards"):
    in full the first time, one line after.

**Adding the other front door** is an update like any other: load its
skill and make the project look like `templates/both/`.
- To a web app: copy `both/frontend/` and
  `backend/src/example_prompts.py`, move `web/src/` and
  `web/index.html` into `frontend/web/`, import the client from
  `@api/…`, and point `.rbtrc`'s `generate --react=` at
  `frontend/api` (one output directory per project; two `node_modules`
  would load React twice). Delete `web/`. The SPA now serves under
  `/__/frontend/web/`, where a deep link to a path route 404s: switch
  the router to hash routes (`#/kind/id`; plugin-browser, 1.6.0).
- To an MCP UI: copy `both/frontend/web/`, and fill `__Title__` and
  `__Initial__` in its `index.html`.
Then switch the AI's methods to `mcp=Tool()`, add any `UI()` methods,
write the new front door's scenarios, and take `AGENTS.md`'s
frontend rows from `templates/both/AGENTS.md`.
