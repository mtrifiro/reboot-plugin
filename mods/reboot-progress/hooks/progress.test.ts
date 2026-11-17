import { describe, expect, test } from 'claude-code/testing'

import {
  appLinks,
  backendPort,
  dashboardPort,
  listeningPorts,
  API_START_MS,
  apiTrouble,
  devRunState,
  isDevRunning,
  isRebootCommand,
  isRebootSkill,
  parentsIn,
  projectPorts,
  vitePortOf,
  observe,
  STOP_POLLS,
  UNWATCHED,
} from './progress'
import type { Watch } from './progress'

describe('links', () => {
  const ports = (...p: number[]) => new Set(p)

  test('the dashboard, while it listens', () => {
    expect(appLinks(ports(9871), { backendPort: 9991, dashboardPort: 9871, vitePort: 5273, hasWebApp: true }).dashboard).toBe(
      'http://127.0.0.1:9871/',
    )
    expect(appLinks(ports(), { backendPort: 9991, dashboardPort: 9871, vitePort: 5273, hasWebApp: true }).dashboard).toBe(null)
    // Another project's dashboard on the default port is not this one's.
    expect(appLinks(ports(9871), { backendPort: 9991, dashboardPort: 9872, vitePort: 5273, hasWebApp: true }).dashboard).toBe(null)
  })

  test("the dashboard's port is the project's .rbtrc's", () => {
    expect(dashboardPort('dev run --python\n')).toBe(9871)
    expect(dashboardPort('dev run --dashboard-port=9881\n')).toBe(9881)
    expect(dashboardPort('dev run --dashboard-port=9872\ndashboard --port=9873\n')).toBe(9873)
  })

  test("Vite's port is the one this project's Vite listens on", () => {
    const ps = [
      '  101 node /w/other/web/node_modules/.bin/vite',
      '  102 node /w/app/web/node_modules/.bin/vite',
      '  103 /w/app/.venv/bin/python -m reboot.dashboard.backend.main',
      '  104 node /w/app/web/node_modules/.bin/vite --port 59198 --strictPort',
      '  105 node /w/app/web/node_modules/.bin/vite preview --port 4273',
    ].join('\n')
    const lsof = [
      'node 101 me 23u IPv6 0xa 0t0 TCP [::1]:5273 (LISTEN)',
      'node 102 me 23u IPv6 0xb 0t0 TCP [::1]:5275 (LISTEN)',
      'node 102 me 24u IPv6 0xc 0t0 TCP [::1]:24678 (LISTEN)',
      'node 104 me 23u IPv6 0xd 0t0 TCP *:59198 (LISTEN)',
      'node 105 me 23u IPv6 0xe 0t0 TCP *:4273 (LISTEN)',
    ].join('\n')
    expect(vitePortOf(lsof, ps, '/w/app')).toBe(5275)
    expect(vitePortOf(lsof, ps, '/w/none')).toBe(null)
    // Only a test suite's Vite and a preview: no dev server to open.
    expect(vitePortOf(lsof, ps.replace(/^ {2}102 .*$/m, ''), '/w/app')).toBe(null)
  })

  test("the app is only a web app's page, while its Vite serves", () => {
    expect(appLinks(ports(5273), { backendPort: 9991, dashboardPort: 9871, vitePort: 5273, hasWebApp: true }).app).toBe(
      'http://localhost:5273/',
    )
    expect(appLinks(ports(9991), { backendPort: 9991, dashboardPort: 9871, vitePort: null, hasWebApp: true }).app).toBe(null)
    // An MCP UI alone has no page of its own: its backend is the API.
    expect(appLinks(ports(9991), { backendPort: 9991, dashboardPort: 9871, vitePort: 4444, hasWebApp: false }).app).toBe(null)
  })

  test("the API, the backend's root while it listens", () => {
    expect(appLinks(ports(9991), { backendPort: 9991, dashboardPort: 9871, vitePort: null, hasWebApp: false }).api).toBe(
      'http://localhost:9991/',
    )
    expect(appLinks(ports(9991, 5273), { backendPort: 9991, dashboardPort: 9871, vitePort: 5273, hasWebApp: true }).api).toBe(
      'http://localhost:9991/',
    )
    expect(appLinks(ports(9992), { backendPort: 9991, dashboardPort: 9871, vitePort: null, hasWebApp: false }).api).toBe(null)
  })
})

describe("the project's own ports", () => {
  // Rbt's Envoy runs from a temporary directory: its parents name the project.
  const ps = [
    '  30740 /bin/uv run rbt dashboard',
    '  30748 /w/app/.venv/bin/python /w/app/.venv/bin/rbt dashboard',
    '  30768 /w/app/.venv/bin/python -m reboot.dashboard.backend.main',
    '  30787 /bin/envoy -c /tmp/tmphq/envoy.yaml',
    '  36664 /w/other/.venv/bin/python /w/other/.venv/bin/rbt dashboard',
    '  36670 /w/other/.venv/bin/python -m reboot.dashboard.backend.main',
    '  36680 /bin/envoy -c /tmp/tmp5h/envoy.yaml',
    '  97086 /w/app/.venv/bin/python /w/app/backend/src/main.py',
    '  97114 /bin/envoy -c /tmp/tmpkx/envoy.yaml',
    '    637 /System/ControlCenter',
  ].join('\n')
  const tree = parentsIn(
    ['30740 1', '30748 30740', '30768 30748', '30787 30768', '36664 1', '36670 36664', '36680 36670', '97086 1', '97114 97086', '637 1']
      .map(l => `  ${l}`)
      .join('\n'),
  )
  const lsof = [
    'envoy 30787 me 21u IPv4 0xe 0t0 TCP *:9871 (LISTEN)',
    'envoy 36680 me 21u IPv4 0x3 0t0 TCP *:9872 (LISTEN)',
    'envoy 97114 me 21u IPv4 0x2 0t0 TCP *:9991 (LISTEN)',
    'ControlCe 637 me 11u IPv4 0x9 0t0 TCP *:5000 (LISTEN)',
  ].join('\n')

  test("a port held by Envoy under this project's rbt", () => {
    expect([...projectPorts(lsof, ps, tree, '/w/app')].sort()).toEqual([9871, 9991])
  })

  test("another project's dashboard, on a port this one might use, is not this one's", () => {
    expect([...projectPorts(lsof, ps, tree, '/w/other')]).toEqual([9872])
    expect([...projectPorts(lsof, ps, tree, '/w/ap')]).toEqual([])
  })

  test('a process with no parents known counts only by its own command', () => {
    expect([...projectPorts(lsof, ps, new Map(), '/w/app')]).toEqual([])
  })
})

describe("the API's health under rbt dev run", () => {
  const crash = [
    '\x1b[32mStarting application with name "app"...\x1b[0m',
    'Application is serving traffic ...',
    'Application modified; restarting ... ',
    'Restarting application with name "app"...',
    'Traceback (most recent call last):',
    '  File "/w/app/.venv/lib/python3.12/site-packages/reboot/aio/applications.py", line 900, in run',
    '  File "/w/app/backend/src/main.py", line 12, in <module>',
    '    from servicers.guest import GuestServicer',
    '  File "/w/app/backend/src/servicers/guest.py", line 3, in <module>',
    '    from reboot.api import Nope',
    '  File "/w/app/.venv/lib/python3.12/site-packages/reboot/api/__init__.py", line 1, in <module>',
    "ImportError: cannot import name 'Nope' from 'reboot.api'",
    '',
    '\x1b[33mApplication exited unexpectedly (with exit status 1) ... waiting for modification\x1b[0m',
    '',
  ].join('\n')

  test('a crash: the exception and the project file it came from', () => {
    expect(devRunState(crash, '/w/app')).toEqual({
      state: 'down',
      reason: "ImportError: cannot import name 'Nope' from 'reboot.api' (backend/src/servicers/guest.py:3)",
    })
  })

  test('with no traceback, the message itself', () => {
    const incompatible =
      'Application is serving traffic ...\nBackwards incompatibility encountered (see `--on-backwards-incompatibility` for more info) ... waiting for modification, or hit `x` to expunge\n'
    expect(devRunState(incompatible, '/w/app')).toEqual({
      state: 'down',
      reason: 'Backwards incompatibility encountered (see `--on-backwards-incompatibility` for more info)',
    })
  })

  test('the last word wins: a restart after a crash is starting, then serving', () => {
    expect(devRunState(`${crash}Application modified; restarting ... \n`, '/w/app')).toEqual({ state: 'starting', reason: null })
    expect(devRunState(`${crash}Application modified; restarting ... \nApplication is serving traffic ...\n`, '/w/app')?.state).toBe(
      'serving',
    )
    expect(devRunState('Installing dependencies\n', '/w/app')).toBe(null)
  })

  test("only this project's rbt dev run counts", () => {
    const ps = '  12 /bin/uv run rbt dev run --no-chaos\n  13 /w/app/.venv/bin/python /w/app/.venv/bin/rbt dev run --no-chaos'
    expect(isDevRunning(ps, '/w/app')).toBe(true)
    expect(isDevRunning(ps, '/w/other')).toBe(false)
    expect(isDevRunning('  14 /w/app/.venv/bin/python /w/app/.venv/bin/rbt dashboard', '/w/app')).toBe(false)
  })

  test('serving, or no dev run at all, is no trouble', () => {
    const base = { output: crash, dir: '/w/app', unservedSince: 0, now: 0 }
    expect(apiTrouble({ ...base, isServing: true, isDevRunning: true })).toBe(null)
    expect(apiTrouble({ ...base, isServing: false, isDevRunning: false })).toBe(null)
    expect(apiTrouble({ ...base, isServing: false, isDevRunning: true })?.state).toBe('down')
  })

  test('with no output to read, starting for a minute, then down with no reason', () => {
    const base = { isServing: false, isDevRunning: true, output: null, dir: '/w/app', unservedSince: 1000 }
    expect(apiTrouble({ ...base, now: 1000 + API_START_MS - 1 })).toEqual({ state: 'starting', reason: null })
    expect(apiTrouble({ ...base, now: 1000 + API_START_MS })).toEqual({ state: 'down', reason: null })
  })
})

describe('ports', () => {
  test('reads ports from lsof, .rbtrc and ps', () => {
    const lsof = 'Python 1 me 3u IPv4 0t0 TCP 127.0.0.1:9991 (LISTEN)\nnode 2 me 4u IPv6 0t0 TCP [::1]:4444 (LISTEN)'
    expect([...listeningPorts(lsof)]).toEqual([9991, 4444])
    expect(backendPort('dev run --python\n')).toBe(9991)
    expect(backendPort('dev run --port=9100\n')).toBe(9100)
  })
})

describe('what puts Reboot work in view', () => {
  test("any of the Reboot plugin's skills, and a typed /reboot: command", () => {
    expect(isRebootSkill('reboot:app')).toBe(true)
    expect(isRebootSkill('reboot:look')).toBe(true)
    expect(isRebootSkill('app')).toBe(false)
    expect(isRebootSkill('other:app')).toBe(false)
    expect(isRebootCommand('/reboot:app build a user friendly interface to Google Analytics')).toBe(true)
    expect(isRebootCommand('  /reboot:feature add transfers')).toBe(true)
    expect(isRebootCommand('/reboot:run')).toBe(true)
    expect(isRebootCommand('/app build it')).toBe(false)
    expect(isRebootCommand('please /reboot:app')).toBe(false)
  })
})

describe('start and stop toasts', () => {
  /** The changes a series of polls announces. */
  const changes = (polls: boolean[]) => {
    let w: Watch = UNWATCHED
    return polls.map(isUp => {
      const r = observe(w, isUp)
      w = r.watch
      return r.change
    })
  }

  test('the first poll only learns the state', () => {
    expect(changes([true])).toEqual([null])
    expect(changes([false])).toEqual([null])
  })

  test('a start is announced at once', () => {
    expect(changes([false, true])).toEqual([null, 'started'])
  })

  test('a stop is announced once it lasts', () => {
    const down = Array(STOP_POLLS).fill(false)
    expect(changes([true, ...down]).at(-1)).toBe('stopped')
    // Then a start again.
    expect(changes([true, ...down, true]).at(-1)).toBe('started')
  })

  test('a restart on save is not announced', () => {
    expect(changes([true, false, false, true, false, true])).toEqual([null, null, null, null, null, null])
  })
})
