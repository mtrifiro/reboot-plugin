// Pure logic: which processes are up, which ports are this project's own,
// the API's health under `rbt dev run`, and when a server's start or stop is
// news. Kept free of `$` so the tests can call it directly.

/**
 * Whether a skill is one of the Reboot plugin's (`reboot:app`,
 * `reboot:feature`, ...): any of them puts Reboot work in view, so the band
 * shows before the project's `.rbtrc` exists.
 */
export const isRebootSkill = (skill: string): boolean => /^reboot:[\w-]+$/.test(skill)

/** Whether a typed prompt opens with a Reboot slash command (`/reboot:app build a todo app`). Namespaced only. */
export const isRebootCommand = (text: string): boolean => /^\s*\/reboot:[\w-]+(\s|$)/.test(text)

export type Health = {
  backend: boolean
}

/** The band's links: the developer dashboard, the app's front end and its API, while each serves. */
export type Links = { dashboard: string | null; app: string | null; api: string | null }

/** `rbt dashboard`'s own default port, for a project whose `.rbtrc` names none. */
export const DASHBOARD_PORT = 9871

/**
 * The links for an app: the dashboard while it listens; the app, only
 * ever its front end, the browser SPA's page while its Vite serves (an
 * MCP UI alone has none); the API, the backend's root while it listens.
 */
export function appLinks(
  ports: Set<number>,
  app: { backendPort: number; dashboardPort: number; vitePort: number | null; hasWebApp: boolean },
): Links {
  const dashboard = ports.has(app.dashboardPort) ? `http://127.0.0.1:${app.dashboardPort}/` : null
  const front = app.hasWebApp && app.vitePort !== null ? `http://localhost:${app.vitePort}/` : null
  const api = ports.has(app.backendPort) ? `http://localhost:${app.backendPort}/` : null

  return { dashboard, app: front, api }
}

/** Ports in LISTEN state from `lsof -nP -iTCP -sTCP:LISTEN` output. */
export function listeningPorts(lsof: string): Set<number> {
  const ports = new Set<number>()
  for (const m of lsof.matchAll(/:(\d+) \(LISTEN\)/g)) ports.add(Number(m[1]))

  return ports
}

/** Whether a command names a path in `dir`: a word, or a flag's value (`--directory=/w/app`), quotes dropped. */
export function namesPath(command: string, dir: string): boolean {
  return command.split(/\s+/).some(word => {
    const path = word.replace(/^[^/=]*=/, '').replace(/^['"]|['"]$/g, '')
    return path === dir || path.startsWith(`${dir}/`)
  })
}

/** Each process's parent, by pid, from `ps -axo pid=,ppid=` output. */
export function parentsIn(ps: string): Map<number, number> {
  const parents = new Map<number, number>()
  for (const m of ps.matchAll(/^\s*(\d+)\s+(\d+)\s*$/gm)) parents.set(Number(m[1]), Number(m[2]))

  return parents
}

/** How many parents up a listener's owner may be: Envoy, under the backend or dashboard, under `rbt`, under `uv run`. */
const OWNER_DEPTH = 4

/**
 * The ports `dir`'s own processes listen on, in `lsof -nP -iTCP
 * -sTCP:LISTEN` output: a port counts when its listener, or a process up
 * to OWNER_DEPTH parents above it, names a path in `dir` in its `ps -axo
 * pid=,command=` line. Rbt's ports are Envoy's, which runs from a
 * temporary directory and names no project, so its parents say whose
 * it is; another project's dashboard on the same port is not this one's.
 */
export function projectPorts(lsof: string, ps: string, parents: ReadonlyMap<number, number>, dir: string): Set<number> {
  const commands = new Map<number, string>()
  for (const m of ps.matchAll(/^\s*(\d+)\s+(.*)$/gm)) commands.set(Number(m[1]), m[2]!)
  const names = (pid: number) => namesPath(commands.get(pid) ?? '', dir)
  const isOwn = (pid: number) => {
    for (let at: number | undefined = pid, up = 0; at !== undefined && at > 1 && up <= OWNER_DEPTH; at = parents.get(at), up++) {
      if (names(at)) return true
    }
    return false
  }
  const ports = new Set<number>()
  for (const m of lsof.matchAll(/^\S+\s+(\d+)\s.*:(\d+) \(LISTEN\)$/gm)) {
    if (isOwn(Number(m[1]))) ports.add(Number(m[2]))
  }

  return ports
}

/**
 * Whether this project's own `rbt dev run` runs, in `ps -axo pid=,command=`
 * output: the `rbt` its `.venv` holds, so the command names the project.
 */
export function isDevRunning(ps: string, dir: string): boolean {
  return ps.split('\n').some(line => /\/rbt\s+dev\s+run\b/.test(line) && namesPath(line, dir))
}

/** How long the API may go unserved under `rbt dev run` before the band calls it down, when no output says why. */
export const API_START_MS = 60 * 1000

/** The API while it doesn't serve and `rbt dev run` runs: starting, or down and, when the output says, why. */
export type ApiTrouble = { state: 'starting' | 'down'; reason: string | null }

/** Terminal colors, which `rbt` writes into its output. */
const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g

/**
 * What `rbt dev run`'s output says last of the app: serving, starting
 * (`Starting`, `Restarting`, `Application modified; restarting`, or
 * stopped serving with no reason yet), or down (`... waiting for
 * modification`), and why: the last exception and the project's own
 * file and line it came from, else the message itself. Null: nothing yet.
 */
export function devRunState(output: string, dir: string): { state: 'serving' | 'starting' | 'down'; reason: string | null } | null {
  const lines = output.replace(ANSI, '').replace(/\r/g, '').split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!.trim()
    if (/^Application is serving traffic\b/.test(line)) return { state: 'serving', reason: null }
    if (/^(Starting|Restarting)\b.*\bapplication\b|^Application modified; restarting\b|^Application stopped serving traffic\b/.test(line)) {
      return { state: 'starting', reason: null }
    }
    const waiting = line.match(/^(.*?)\s*\.\.\.\s*waiting for modification\b/)
    if (waiting) return { state: 'down', reason: failureIn(lines.slice(0, i), dir) ?? (waiting[1] || null) }
  }

  return null
}

/**
 * The failure a traceback before a "waiting for modification" names: its
 * exception line, with the last frame in the project's own code (outside
 * its `.venv`) as `path:line`, relative to `dir`. Only the lines since
 * the app last started or served count.
 */
function failureIn(lines: string[], dir: string): string | null {
  let error: string | null = null
  let frame: string | null = null
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!.trim()
    if (/^Application is serving traffic\b|^(Starting|Restarting)\b.*\bapplication\b|^Application modified; restarting\b/.test(line)) break
    if (error === null && /^[A-Za-z_][\w.]*(Error|Exception|Exit|Interrupt|Warning)\b(:|$)/.test(line)) error = line
    const at = line.match(/^File "([^"]+)", line (\d+)/)
    if (error !== null && frame === null && at && at[1]!.startsWith(`${dir}/`) && !at[1]!.includes('/.venv/')) {
      frame = `${at[1]!.slice(dir.length + 1)}:${at[2]}`
    }
  }
  if (error === null) return null
  const short = error.length > 160 ? `${error.slice(0, 159)}…` : error

  return frame !== null ? `${short} (${frame})` : short
}

/**
 * The API's trouble at a poll: none while it serves or `rbt dev run` isn't
 * running (stopped, not down); else what the output says, or, with no
 * output to read, starting until API_START_MS after it stopped serving,
 * then down with no reason.
 */
export function apiTrouble(api: {
  isServing: boolean
  isDevRunning: boolean
  output: string | null
  dir: string
  unservedSince: number
  now: number
}): ApiTrouble | null {
  if (api.isServing || !api.isDevRunning) return null
  const said = api.output !== null ? devRunState(api.output, api.dir) : null
  if (said?.state === 'down') return { state: 'down', reason: said.reason }
  // Serving per the output but not on the port: the port's check settles it.
  return api.now - api.unservedSince < API_START_MS ? { state: 'starting', reason: null } : { state: 'down', reason: null }
}

/** The backend port: `dev run --port=N` in `.rbtrc`, else 9991. */
export function backendPort(rbtrc: string): number {
  const m = rbtrc.match(/^\s*dev run\s+--port[= ](\d+)/m)

  return m ? Number(m[1]) : 9991
}

/**
 * The dashboard's port: `dashboard --port=N` in `.rbtrc` (where this
 * project's dashboard starts), else `dev run --dashboard-port=N` (where
 * its dev loop looks for it), else `rbt dashboard`'s default.
 */
export function dashboardPort(rbtrc: string): number {
  const m = rbtrc.match(/^\s*dashboard\s+--port[= ](\d+)/m) ?? rbtrc.match(/^\s*dev run\s+--dashboard-port[= ](\d+)/m)

  return m ? Number(m[1]) : DASHBOARD_PORT
}

/**
 * The port this project's Vite serves on, read from the running process,
 * not a config: a `vite` in `ps -axo pid=,command=` output whose command
 * names a path in `dir`, and the lowest port it listens on in `lsof -nP
 * -iTCP -sTCP:LISTEN` output; null while none runs. A test suite's Vite
 * (`--strictPort` on a port of its own) and `vite preview` are not the
 * one a person opens.
 */
export function vitePortOf(lsof: string, ps: string, dir: string): number | null {
  const pids = new Set<number>()
  for (const line of ps.split('\n')) {
    const m = line.match(/^\s*(\d+)\s+(.*)$/)
    const isDev = m && /\bvite\b/.test(m[2]!) && !/--strictPort|\bvite\s+preview\b/.test(m[2]!)
    if (m && isDev && m[2]!.includes(`${dir}/`)) pids.add(Number(m[1]))
  }
  const ports: number[] = []
  for (const m of lsof.matchAll(/^.+?\s+(\d+)\s+\S+\s+\S+\s+IPv[46]\b.*:(\d+) \(LISTEN\)$/gm)) {
    if (pids.has(Number(m[1]))) ports.push(Number(m[2]))
  }

  return ports.length > 0 ? Math.min(...ports) : null
}

/**
 * What a poll has seen of one server: whether it was last announced up
 * (null before the first poll), and how many polls in a row have disagreed.
 */
export type Watch = { isUp: boolean | null; misses: number }

export const UNWATCHED: Watch = { isUp: null, misses: 0 }

/**
 * Polls in a row a server must be down before its stop is announced.
 * `rbt dev run` restarts the backend on each save, which reads as down for
 * a poll or two; a stop that lasts three (15 seconds) is real.
 */
export const STOP_POLLS = 3

/**
 * The watch after a poll, and the change to announce, if any. The first poll
 * only learns the state: a server already running when the session starts
 * isn't news. A start counts at once; a stop once it lasts STOP_POLLS.
 */
export function observe(w: Watch, isUp: boolean): { watch: Watch; change: 'started' | 'stopped' | null } {
  if (w.isUp === null || w.isUp === isUp) return { watch: { isUp, misses: 0 }, change: null }
  if (isUp) return { watch: { isUp, misses: 0 }, change: 'started' }
  const misses = w.misses + 1

  return misses >= STOP_POLLS
    ? { watch: { isUp: false, misses: 0 }, change: 'stopped' }
    : { watch: { isUp: true, misses }, change: null }
}
