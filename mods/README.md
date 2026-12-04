# Mods

Claude Code mods that ship with the Reboot plugin: plugins of function
hooks that draw in Claude Code's interface and act on tool calls. Each
is its own plugin, listed in `.claude-plugin/marketplace.json` as a
dependency of `reboot`, so installing `reboot` in Claude Code installs
them too.

**Claude Code only.** Codex reads the shared `hooks/hooks.json` and
rejects its `modules` key, so a mod never goes there, and Codex's
catalog (`.agents/plugins/marketplace.json`) doesn't list the mods.
Anything a mod enforces is also written into the skills, which Codex
reads. A rule that only needs to refuse a tool call belongs in a
command hook that both agents run, not a mod: the schema guard was a
mod and is now `hooks/schema-guard.sh`.

| Mod | What it does |
| --- | --- |
| [`reboot-progress`](reboot-progress/) | The band above the prompt, only in a Reboot project or once Reboot work is in view (a `reboot:` skill ran or a `/reboot:` command was typed); another repository's session sees nothing and no summary is asked for. A Status heading over a sentence on what is being worked on now (the state types, methods and files involved; each prompt, and the narration at most once every ten seconds, is summarized by a Sonnet call on the session's own credentials, about two thousand input tokens each, and none is made while the band is hidden). Buttons for the dashboard, the app (a web app's page: the backend's own root with `--web-app`, else the page its Vite serves) and the API (the backend's root, left out while App already opens it), each only while this project's own processes serve it, so another project's server on the same port shows none; addresses on hover. Under portless (`--portless` in the `.rbtrc` config `rbt dev run` runs under) these are the portless names, `https://<app>.localhost/` and `https://dashboard-<app>.localhost/`, served on the ports portless's `routes.json` names; on plain ports, the `.rbtrc`'s ports. While this project's `rbt dev run` runs and the API doesn't serve, its button stays: dim with an ellipsis while it starts, a red mark once it is down (a yellow one on App), with the exception and the project file and line it came from on hover and in a toast, read from the output of a dev run sent to the background (with no output, down after a minute unserved). How far a test run is (its output's percentage and failures). A deploy's stage and time so far (checking, building and pushing the image, rolling out, starting up, publishing the frontend), toasts for how it ended, and Cloud and Site buttons (MCP for an MCP app) for addresses that answer, checked once a minute and kept for the project across sessions. Only a process that runs `rbt cloud up` or `wrangler pages deploy` counts as a deploy. Toasts when the API or the dashboard starts or stops. |

## How a mod works

A mod is a folder with a manifest, a hooks file and one hooks module:

```
<mod>/
├── .claude-plugin/plugin.json   # name, version, description, "types"
├── hooks/
│   ├── hooks.json               # { "modules": ["./register.tsx"] }
│   ├── register.tsx             # export const register: Register = on => { ... }
│   ├── <logic>.ts               # pure functions, no $: unit-tested
│   └── *.test.ts                # claude plugin test
└── types/index.d.ts             # the state the mod keeps (PluginState)
```

- **Hooks.** `on(event, matcher?, hook)` adds a hook; every hook is
  `($, e, next)`. `e` is the event's input; `next(e)` runs the other
  plugins and then Claude Code's own behavior. A hook watches (`await
  next(e)` and reads the result), rewrites (`next({ ...e, … })`) or
  answers by itself (returning `{ deny }` refuses the call).
- **`$`** is the mod's only way out (no Node, no DOM): `$.fs`,
  `$.process`, `$.model`, `$.ui`, `$.store`, …, each spelled noun then
  method.
- **Drawing.** A `ui.render` hook on a component (`AbovePrompt` for the
  band) returns a tree of `Box`, `Text`, `Button`, … from the surface's
  own element table (`$.ui.resolve(e)`): terminal, desktop, vscode or
  mobile. Each surface lays the tree out its own way.
- **State.** `$.state` (`atom`, `read`, `update`) holds a session's
  values and redraws what reads them; `$.store` keeps values across
  sessions (`reboot-progress` keeps each project's deployed addresses there). The
  module's own variables start over on every reload.
- **Fail open.** Every hook on a gating event (`tool.call`,
  `prompt.submit`) ends in `.catch(($, e, next) => next(e))`, so a bug in
  a mod never blocks the person's work (the engine skips a failed hook by
  default; the `.catch` says so where it matters).

The API is early access and may change between releases; the
declarations Claude Code writes beside a loaded mod
(`.claude-plugin/types/`, gitignored) are the authority.

## Running them while you work on them

Load the mods from this checkout, so an edit here is what runs. In
`~/.claude/settings.json` (user settings; a project's settings can't
set it):

```json
"env": {
  "CLAUDE_CODE_PLUGIN_DIRS": "/path/to/reboot-plugin/mods/reboot-progress"
}
```

or for one session, `claude --plugin-dir mods/reboot-progress`. A
terminal session watches the folder and reloads on save; the Claude
desktop app loads a mod when a session starts, so see a change there
in a new session. Don't also install the mods from the marketplace on
the same machine, or both copies load.

## Checks before a commit

From the mod's folder:

```sh
claude plugin validate .     # manifest, module and what it calls, as the engine reads them
claude plugin test .         # the *.test.ts files, against the engine itself
tsc -p .                     # once the mod has loaded (it writes the tsconfig and types)
```

CI runs the first two for every mod on the latest Claude Code
(`tools/check-mods.sh`, the `mods` job in
`.github/workflows/skills-checks.yml`). `tsc` stays local: the engine
writes a mod's tsconfig and types only when a session loads it.

- **Logic** that needs no `$` lives in plain modules (`progress.ts`,
  `activity.ts`, `deploy.ts`) with unit tests.
- **Drawing** is tested by mounting the component on both the terminal
  and desktop surfaces (`$.ui.mount`), pressing buttons by key.
- **Behavior that involves a model** (the activity summaries) is checked by running real prompts through it: a
  headless `claude -p --plugin-dir <mod>` session with `--debug-file`,
  or the prompt function's output through `claude -p --model sonnet`.
- **Layout isn't covered.** The tests check what a tree holds, not how
  a surface lays it out, so look at a layout change in the Claude app
  before calling it done.

## Shipping

Bump the mod's `version` in its `.claude-plugin/plugin.json` with every
change that ships: an install keyed by version never sees an update
otherwise.

A new mod is a folder here plus an entry in
`.claude-plugin/marketplace.json` (its `source` the folder) and its name
in `reboot`'s `dependencies`. Never add its `modules` to the root
`hooks/hooks.json` (Codex reads that file).
