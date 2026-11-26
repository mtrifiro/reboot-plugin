import { expect, mock, test } from 'claude-code/testing'

const PLUGIN = 'reboot-progress'

// The test runtime has timers; the hooks module's typings don't declare them.
const wait = (ms: number) =>
  new Promise<void>(resolve =>
    (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout(resolve, ms),
  )
const BAND = { hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 120 }

/** The band's heading: Reboot Status on the terminal, which has no logo; Status elsewhere. */
const HEADING = (surface: string) => (surface === 'terminal' ? /^Reboot Status$/ : /^Status$/)

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a Reboot skill shows the band, with no stage in front of Now, on ${surface}`, async ($, on) => {
    // Stand in for the engine beneath: every tool call succeeds.
    on('tool.call', () => ({ result: {}, text: 'ok' }) as never)
    on('fs.exists', () => ({ value: false }) as never)
    on('clock.now', () => ({ value: 1000 }) as never)
    // The engine's own band is empty.
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box } = $.ui.resolve(e)

      return h(Box, {}) as never
    })

    const empty = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    expect(await empty.findAll({ text: /Reboot/ })).toEqual([])
    await empty.unmount()

    // Another plugin's skill puts no Reboot work in view.
    await $.tool.call({ tool: 'Skill', skill: 'other:app' })
    const other = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    expect(await other.findAll({ text: /Reboot/ })).toEqual([])
    await other.unmount()

    await $.tool.call({ tool: 'Skill', skill: 'reboot:app' })
    await $.tool.call({
      tool: 'Write',
      file_path: '/w/app/backend/src/servicers/app.py',
      content: 'def authorizer(self): ...',
    })

    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    // A static Status heading: neither the kind of work nor a step.
    expect((await band.findAll({ type: 'Text', text: HEADING(surface) })).length).toBe(1)
    expect(await band.findAll({ type: 'Text', text: /^(Building|Adding Feature|Fixing|Done)$/ })).toEqual([])
    expect(await band.findAll({ type: 'Text', text: /access rules|backend|screens/ })).toEqual([])
    // No Flywheel stage in front of the sentence. (Matched as strings: a
    // RegExp with a non-ASCII character does not survive the kit's transport.)
    for (const stage of ['Design \u00b7 ', 'Prove \u00b7 ', 'Promote \u00b7 ']) {
      expect(await band.findAll({ type: 'Text', text: stage })).toEqual([])
    }
    expect((await band.findAll({ type: 'Text', text: 'Idle' })).length).toBe(1)
    // No progress bar.
    expect(await band.findAll({ type: 'Text', text: /█|░/ })).toEqual([])

    await $.command.run({ command: 'reboot-progress', args: 'hide' } as never)
    expect(await band.findAll({ text: /Reboot/ })).toEqual([])
  })
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`the activity columns draw on ${surface}`, async ($, on) => {
    on('session.cwd', () => ({ value: '/w/app' }) as never)
    on('fs.exists', ($, e) => ({ value: (e as { path: string }).path === '/w/app/.rbtrc' }) as never)
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box } = $.ui.resolve(e)

      return h(Box, {}) as never
    })
    // The model names the task; the prompt goes through.
    on('model.complete', () => ({ value: { isAnswered: true, text: 'Writing the servicers\nWrote the servicers' } }) as never)
    on('prompt.submit', ($, e) => ({ text: e.text }) as never)

    await $.prompt.submit({ text: 'Write the servicers for the app, then the tests.' } as never)
    await wait(50) // the summary runs in the background

    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    expect((await band.findAll({ type: 'Text', text: 'Writing the servicers' })).length).toBe(1)
    // The status alone, with no Now heading over it.
    expect(await band.findAll({ type: 'Text', text: /^Now$/ })).toEqual([])
    expect(await band.findAll({ type: 'Text', text: /Just completed/ })).toEqual([])
  })
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a typed /reboot:app shows the band at once on ${surface}`, async ($, on) => {
    on('fs.exists', () => ({ value: false }) as never)
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box } = $.ui.resolve(e)

      return h(Box, {}) as never
    })
    on('model.complete', () => ({ value: { isAnswered: true, text: 'NOW: Planning the dashboard\nDONE: NONE' } }) as never)
    on('prompt.submit', ($, e) => ({ text: e.text }) as never)

    await $.prompt.submit({ text: '/reboot:app build a user friendly interface to Google Analytics' } as never)

    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    expect((await band.findAll({ type: 'Text', text: /Reboot/ })).length).toBe(1)
    expect((await band.findAll({ type: 'Text', text: HEADING(surface) })).length).toBe(1)
  })
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a prompt the summary calls a fix shows its Now on ${surface}`, async ($, on) => {
    on('session.cwd', () => ({ value: '/w/app' }) as never)
    on('fs.exists', ($, e) => ({ value: (e as { path: string }).path === '/w/app/.rbtrc' }) as never)
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box } = $.ui.resolve(e)

      return h(Box, {}) as never
    })
    on('model.complete', () =>
      ({ value: { isAnswered: true, text: 'NOW: Fixing the sign-in button\nDONE: NONE\nTASK: NEW FIX' } }) as never,
    )
    on('prompt.submit', ($, e) => ({ text: e.text }) as never)

    await $.prompt.submit({ text: 'The sign-in button does nothing when I click it.' } as never)
    await wait(50) // the summary runs in the background

    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    expect((await band.findAll({ type: 'Text', text: /Reboot/ })).length).toBe(1)
    expect((await band.findAll({ type: 'Text', text: 'Fixing the sign-in button' })).length).toBe(1)
    expect((await band.findAll({ type: 'Text', text: HEADING(surface) })).length).toBe(1)
  })
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`under portless the App button opens the app's portless name, with no API button repeating it, on ${surface}`, async ($, on) => {
    const opened: string[][] = []
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box } = $.ui.resolve(e)

      return h(Box, {}) as never
    })
    on('tool.call', () => ({ result: {}, text: 'ok' }) as never)
    on('session.cwd', () => ({ value: '/w/site' }) as never)
    on('fs.exists', ($, e) => ({ value: ['/w/site/.rbtrc', '/w/site/frontend/web'].includes((e as { path: string }).path) }) as never)
    on('env.get', ($, e) => ({ value: (e as { name: string }).name === 'HOME' ? '/h' : undefined }) as never)
    on('fs.read', ($, e) => {
      const path = (e as { path: string }).path
      const value =
        path === '/w/site/.rbtrc'
          ? [
              'dev run --default-config=portless',
              'dev run:portless --portless',
              'dev run:portless --web-app',
              'dev run:ports --port=9992',
              'dev run:ports --web-app',
              'dev run --application-name=site',
            ].join('\n')
          : path === '/h/.portless/routes.json'
            ? JSON.stringify([
                { hostname: 'frontend-site.localhost', port: 4044, pid: 18 },
                { hostname: 'site.localhost', port: 53072, pid: 0 },
              ])
            : ''
      return { value } as never
    })
    on('process.run', ($, e) => {
      const argv = (e as { argv: string[] }).argv
      if (argv[0] === 'open') opened.push(argv)
      // Envoy, under this project's rbt, holds the port portless routes to;
      // Vite, under portless, its own.
      const stdout =
        argv[0] === 'lsof'
          ? ['envoy 9 me 3u IPv4 0t0 TCP *:53072 (LISTEN)', 'node 8 me 3u IPv4 0t0 TCP 127.0.0.1:4044 (LISTEN)'].join('\n')
          : argv[0] === 'ps' && argv[2] === 'pid=,command='
            ? [
                '  7 /w/site/.venv/bin/python /w/site/.venv/bin/rbt dev run --no-chaos',
                '  8 node /w/site/frontend/node_modules/.bin/vite --port 4044 --strictPort --host 127.0.0.1',
                '  9 /tmp/envoy -c /tmp/envoy.yaml',
              ].join('\n')
            : argv[0] === 'ps'
              ? '  7 1\n  8 1\n  9 7'
              : ''
      return { value: { exitCode: 0, stdout, stderr: '' } } as never
    })

    await $.tool.call({ tool: 'Bash', command: 'uv run rbt dev run' })
    await wait(50)

    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    expect((await band.findAll({ type: 'Text', text: /^ ?Opens the app: https:\/\/site\.localhost\/$/ })).length).toBe(1)
    expect(await band.findAll({ type: 'Text', text: /Opens the app.s API/ })).toEqual([])
    expect(await band.findAll({ type: 'Text', text: /4044|9991|9992/ })).toEqual([])
    await band.press({ key: 'app' })
    expect(opened).toEqual([['open', 'https://site.localhost/']])
  })
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`the Dashboard button opens the dashboard in the browser on ${surface}`, async ($, on) => {
    const opened: string[][] = []
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box } = $.ui.resolve(e)

      return h(Box, {}) as never
    })
    on('tool.call', () => ({ result: {}, text: 'ok' }) as never)
    on('session.cwd', () => ({ value: '/w/app' }) as never)
    on('fs.exists', ($, e) => ({ value: (e as { path: string }).path === '/w/app/.rbtrc' }) as never)
    on('fs.read', () => ({ value: '' }) as never)
    on('ui.status', () => ({ value: undefined }) as never)
    on('process.run', ($, e) => {
      const argv = (e as { argv: string[] }).argv
      if (argv[0] === 'open') opened.push(argv)
      // The dashboard's listener is this project's own process.
      const stdout =
        argv[0] === 'lsof'
          ? 'rbt 7 me 3u IPv4 0t0 TCP 127.0.0.1:9871 (LISTEN)'
          : argv[0] === 'ps' && argv[2] === 'pid=,command='
            ? '  7 /w/app/.venv/bin/python /w/app/.venv/bin/rbt dashboard'
            : ''
      return { value: { exitCode: 0, stdout, stderr: '' } } as never
    })

    // Starting the app checks what is serving, which finds the dashboard.
    await $.tool.call({ tool: 'Bash', command: 'uv run rbt dev run' })
    await wait(50)

    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    // Its address waits, hidden, for the pointer on the button.
    expect((await band.findAll({ type: 'Text', text: /^ ?Opens the dashboard: http:\/\/127\.0\.0\.1:9871\/$/ })).length).toBe(1)
    await band.press({ key: 'dashboard' })
    expect(opened).toEqual([['open', 'http://127.0.0.1:9871/']])
  })
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`Now leaves "Idle" the moment a prompt is sent on ${surface}`, async ($, on) => {
    on('session.cwd', () => ({ value: '/w/app' }) as never)
    on('fs.exists', ($, e) => ({ value: (e as { path: string }).path === '/w/app/.rbtrc' }) as never)
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box } = $.ui.resolve(e)

      return h(Box, {}) as never
    })
    // The summary never comes back: Now must still not wait.
    on('model.complete', () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
    on('prompt.submit', ($, e) => ({ text: e.text }) as never)

    await $.prompt.submit({ text: "let's add the YOY feature" } as never)

    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    expect(await band.findAll({ type: 'Text', text: /^Idle$/ })).toEqual([])
  })
}

test('the Reboot logo draws beside Reboot where the surface has Svg; the terminal says Reboot Status', async ($, on) => {
  on('fs.exists', () => ({ value: false }) as never)
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box } = $.ui.resolve(e)

    return h(Box, {}) as never
  })
  on('tool.call', () => ({ result: {}, text: 'ok' }) as never)
  await $.tool.call({ tool: 'Skill', skill: 'reboot:app' })

  const desktop = await $.ui.mount({ plugin: PLUGIN, surface: 'desktop', component: 'AbovePrompt', props: BAND as never })
  expect((await desktop.findAll({ type: 'Svg' })).length).toBe(1)
  const terminal = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: BAND as never })
  expect(await terminal.findAll({ type: 'Svg' })).toEqual([])
  // Where the logo can't draw, the heading names Reboot, in green, and
  // nothing sits at the right.
  const [heading] = await terminal.findAll({ type: 'Text', text: /^Reboot Status$/ })
  expect((heading as { props: { color?: string } }).props.color).toBe('success')
  expect(await terminal.findAll({ type: 'Text', text: /^(Reboot|Status)$/ })).toEqual([])
  // A rule after it to the right edge, on the terminal alone.
  expect((await terminal.findAll({ type: 'Text', text: /^─+$/ })).length).toBe(1)
  expect(await desktop.findAll({ type: 'Text', text: /^─+$/ })).toEqual([])
  // The app keeps Status on the left and the logo and Reboot on the right.
  expect((await desktop.findAll({ type: 'Text', text: /^Status$/ })).length).toBe(1)
  const [plain] = await desktop.findAll({ type: 'Text', text: /^Reboot$/ })
  expect((plain as { props: { color?: string } }).props.color).toBe(undefined)
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a deploy's output toasts and adds a Cloud button on ${surface}`, async ($, on) => {
    const toasts: string[] = []
    const opened: string[][] = []
    // The deployed app answers its link's check, before the check's own
    // five-second limit (which the test clock would otherwise reach at once).
    on('http.fetch', () => ({ value: { status: 200, ok: true, headers: {}, text: '' } }) as never)
    on('clock.sleep', () => new Promise(() => undefined) as never)
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box } = $.ui.resolve(e)

      return h(Box, {}) as never
    })
    on('clock.now', () => ({ value: 1000 }) as never)
    on('ui.toast', ($, e) => {
      toasts.push((e as { text: string }).text)
      return { value: undefined } as never
    })
    on('process.run', ($, e) => {
      opened.push((e as { argv: string[] }).argv)
      return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
    })
    on('tool.call', () =>
      ({
        result: {},
        text: "'app' revision 7 is available:\n\n  Your API is available at:      https://a1b2c3.c1.rbt.cloud:9991\n",
      }) as never,
    )

    await $.tool.call({ tool: 'Bash', command: 'uv run rbt cloud up --organization=acme' })

    expect(toasts).toEqual(['Deployed revision 7 to Reboot Cloud'])
    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    expect((await band.findAll({ type: 'Text', text: /Deploying to Reboot Cloud: revision 7 is starting up/ })).length).toBe(1)
    await band.press({ key: 'cloud' })
    expect(opened).toContainEqual(['open', 'https://a1b2c3.c1.rbt.cloud:9991'])
  })
}

for (const kind of ['an MCP UI', 'a web app serving MCP'] as const) {
  test(`${kind} deployed to Reboot Cloud gets an MCP button that opens its own connect page`, async ($, on) => {
    const opened: string[][] = []
    // The deployed app answers its link's check, before the check's own
    // five-second limit (which the test clock would otherwise reach at once).
    on('http.fetch', () => ({ value: { status: 200, ok: true, headers: {}, text: '' } }) as never)
    on('clock.sleep', () => new Promise(() => undefined) as never)
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box } = $.ui.resolve(e)

      return h(Box, {}) as never
    })
    on('clock.now', () => ({ value: 1000 }) as never)
    on('session.cwd', () => ({ value: '/w/app' }) as never)
    const files = kind === 'an MCP UI' ? ['/w/app/.rbtrc', '/w/app/frontend/mcp'] : ['/w/app/.rbtrc']
    on('fs.exists', ($, e) => ({ value: files.includes((e as { path: string }).path) }) as never)
    on('fs.read', ($, e) => {
      const isMain = kind !== 'an MCP UI' && (e as { path: string }).path === '/w/app/backend/src/main.py'
      return { value: isMain ? 'Application(servicers=[], example_prompts=example_prompts)' : '' } as never
    })
    on('ui.status', () => ({ value: undefined }) as never)
    on('ui.toast', () => ({ value: undefined }) as never)
    on('process.run', ($, e) => {
      const argv = (e as { argv: string[] }).argv
      if (argv[0] === 'open') opened.push(argv)
      return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
    })
    on('tool.call', () =>
      ({
        result: {},
        text: "'app' revision 7 is available:\n\n  Your API is available at:      https://a1b2c3.prod1.rbt.cloud:9991\n",
      }) as never,
    )

    await $.tool.call({ tool: 'Bash', command: 'uv run rbt cloud up --organization=acme' })
    // Starting the app polls, which finds that it serves MCP.
    await $.tool.call({ tool: 'Bash', command: 'uv run rbt dev run' })
    await wait(50)

    const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: BAND as never })
    expect(await band.findAll({ type: 'Button', text: /Cloud/ })).toEqual([])
    await band.press({ key: 'mcp' })
    expect(opened).toEqual([['open', 'https://a1b2c3.prod1.rbt.cloud/']])
  })
}

test('a turn waiting on tests in the foreground shows how long they have run', async ($, on) => {
  let release = () => {}
  const blocked = new Promise<void>(resolve => (release = resolve))
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box } = $.ui.resolve(e)

    return h(Box, {}) as never
  })
  on('clock.now', () => ({ value: 1000 }) as never)
  on('session.cwd', () => ({ value: '/w/app' }) as never)
  on('fs.exists', ($, e) => ({ value: (e as { path: string }).path === '/w/app/.rbtrc' }) as never)
  on('fs.read', () => ({ value: '' }) as never)
  on('ui.status', () => ({ value: undefined }) as never)
  on('model.complete', () => ({ value: { isAnswered: false, reason: 'empty-reply' } }) as never)
  on('prompt.submit', ($, e) => ({ text: e.text }) as never)
  // The test run shows in ps, piped, so its output says nothing.
  on('process.run', () =>
    ({ value: { exitCode: 0, stdout: '  9 /w/app/.venv/bin/python /w/app/.venv/bin/pytest -m critical -q', stderr: '' } }) as never,
  )
  on('tool.call', async ($, e) => {
    if (/pytest/.test(String((e as { command?: string }).command))) await blocked
    return { result: {}, text: 'ok' } as never
  })

  await $.prompt.submit({ text: 'run the critical tests' } as never)
  // Starting the app polls, which finds the test run in ps.
  await $.tool.call({ tool: 'Bash', command: 'uv run rbt dev run' })
  await wait(50)
  const tests = $.tool.call({ tool: 'Bash', command: 'timeout 900 uv run pytest -m critical -q 2>&1 | grep -E "passed|failed"' })
  await wait(50)

  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: BAND as never })
  expect((await band.findAll({ type: 'Text', text: 'Waiting for the tests to finish · 0s' })).length).toBe(1)
  release()
  await tests
  const after = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: BAND as never })
  expect(await after.findAll({ type: 'Text', text: /Waiting for the tests/ })).toEqual([])
})

test('narration is summarized at most once per gap, and not while the band is hidden', async ($, on) => {
  let summaries = 0
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box } = $.ui.resolve(e)

    return h(Box, {}) as never
  })
  on('fs.exists', () => ({ value: false }) as never)
  on('clock.now', () => ({ value: 1000 }) as never)
  // The booked slot never comes round within the test.
  on('clock.after', () => new Promise<never>(() => {}) as never)
  on('model.complete', () => {
    summaries++
    return { value: { isAnswered: true, text: 'NOW: Writing the servicers\nDONE: NONE' } } as never
  })
  on('prompt.submit', ($, e) => ({ text: e.text }) as never)
  on('tool.call', () => ({ result: {}, text: 'ok' }) as never)
  const narrate = (text: string, uuid: string) =>
    $.session.append({
      message: { type: 'assistant', content: [{ type: 'text', text }] },
      door: 'response',
      origin: { kind: 'model', model: 'test' },
      uuid,
    } as never)

  await $.tool.call({ tool: 'Skill', skill: 'reboot:app' })
  await narrate('Now writing the servicers for the rooms and the bookings, one method at a time.', 'n-1')
  await narrate('Now writing the authorizers for every servicer, the rules from the design.', 'n-2')
  await wait(50)
  expect(summaries).toBe(1)

  await $.command.run({ command: 'reboot-progress', args: 'hide' } as never)
  await narrate('Now running the scenarios red before any servicer body exists.', 'n-3')
  await $.prompt.submit({ text: 'Run the full suite and tell me what fails.' } as never)
  await wait(50)
  expect(summaries).toBe(1)
})

test('a session outside a Reboot project draws nothing and asks for no summary', async ($, on) => {
  let summaries = 0
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box } = $.ui.resolve(e)

    return h(Box, {}) as never
  })
  on('session.cwd', () => ({ value: '/w/other' }) as never)
  on('fs.exists', () => ({ value: false }) as never)
  on('fs.list', () => ({ value: [] }) as never)
  on('model.complete', () => {
    summaries++
    return { value: { isAnswered: true, text: 'NOW: Fixing the button\nDONE: NONE\nTASK: NEW FIX' } } as never
  })
  on('prompt.submit', ($, e) => ({ text: e.text }) as never)

  await $.prompt.submit({ text: 'The sign-in button does nothing when I click it.' } as never)
  await wait(50)

  expect(summaries).toBe(0)
  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: BAND as never })
  expect(await band.findAll({ text: /Reboot/ })).toEqual([])
})

test('a dry run of the deploy script, or a doc that mentions a site, starts no deploy', async ($, on) => {
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box } = $.ui.resolve(e)

    return h(Box, {}) as never
  })
  on('clock.now', () => ({ value: 1000 }) as never)
  on('tool.call', ($, e) => {
    const command = String((e as { command?: string }).command)
    const text = /dry-run/.test(command) ? 'would deploy revision 8' : 'https://app.pages.dev serves the current build'
    return { result: {}, text } as never
  })

  await $.tool.call({ tool: 'Bash', command: 'scripts/deploy.sh --dry-run' })
  await $.tool.call({ tool: 'Bash', command: 'grep -n pages.dev docs/DEPLOYING.md' })

  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: BAND as never })
  expect(await band.findAll({ text: /Deploying|Site/ })).toEqual([])
})

test("a background deploy's output, read back, toasts and adds the Cloud button", async ($, on) => {
  const toasts: string[] = []
  // The deployed app answers its link's check, before the check's own
  // five-second limit (which the test clock would otherwise reach at once).
  on('http.fetch', () => ({ value: { status: 200, ok: true, headers: {}, text: '' } }) as never)
  on('clock.sleep', () => new Promise(() => undefined) as never)
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box } = $.ui.resolve(e)

    return h(Box, {}) as never
  })
  on('clock.now', () => ({ value: 1000 }) as never)
  on('ui.toast', ($, e) => {
    toasts.push((e as { text: string }).text)
    return { value: undefined } as never
  })
  on('tool.call', ($, e) => {
    const text =
      (e as { tool: string }).tool === 'Bash'
        ? 'Command running in background with ID: b1\nOutput is being written to: /tmp/b1.output'
        : "'app' revision 9 is available:\n\n  Your API is available at:      https://d4e5f6.c1.rbt.cloud:9991\n"
    return { result: {}, text } as never
  })

  await $.tool.call({ tool: 'Bash', command: 'uv run rbt cloud up --organization=acme', run_in_background: true } as never)
  // Its process has exited by the time its output is read.
  await $.tool.call({ tool: 'Read', file_path: '/tmp/b1.output' })

  expect(toasts).toEqual(['Deployed revision 9 to Reboot Cloud'])
  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: BAND as never })
  expect((await band.findAll({ type: 'Button', text: /Cloud/ })).length).toBe(1)
})

test('a deploy address that never answers shows no button, and is forgotten', async ($, on) => {
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box } = $.ui.resolve(e)

    return h(Box, {}) as never
  })
  let now = 1000
  on('clock.now', () => ({ value: now }) as never)
  on('ui.toast', () => ({ value: undefined }) as never)
  // Nothing is deployed there: a test's or a log's made-up address.
  on('http.fetch', () => ({ value: { status: 404, ok: false, headers: {}, text: 'Not found' } }) as never)
  on('tool.call', () =>
    ({
      result: {},
      text: "'app' revision 7 is available:\n\n  Your API is available at:      https://a1b2c3.c1.rbt.cloud:9991\n  https://abc.app.pages.dev serves the current build\n",
    }) as never,
  )

  await $.tool.call({ tool: 'Bash', command: 'uv run rbt cloud up --organization=acme' })
  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: BAND as never })
  expect(await band.findAll({ type: 'Button', text: /Cloud|Site/ })).toEqual([])
})

test("the band lets a project go once its .rbtrc is gone, and follows the session to another", async ($, on) => {
  let cwd = '/w/a'
  let projects = ['/w/a/.rbtrc', '/w/b/.rbtrc']
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box } = $.ui.resolve(e)

    return h(Box, {}) as never
  })
  on('tool.call', () => ({ result: {}, text: 'ok' }) as never)
  on('session.cwd', () => ({ value: cwd }) as never)
  on('fs.exists', ($, e) => ({ value: projects.includes((e as { path: string }).path) }) as never)
  on('fs.list', () => ({ value: [] }) as never)
  on('fs.read', () => ({ value: '' }) as never)
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '' } }) as never)
  on('clock.now', () => ({ value: 1000 }) as never)
  const mount = () => $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: BAND as never })

  await $.tool.call({ tool: 'Write', file_path: '/w/a/api/app/v1/app.py', content: '' })
  const inA = await mount()
  expect((await inA.findAll({ type: 'Text', text: /^Reboot Status$/ })).length).toBe(1)
  await inA.unmount()

  // The session moves to another project.
  cwd = '/w/b'
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Bash', command: 'uv run rbt dev run' })
  await wait(50)
  const inB = await mount()
  expect((await inB.findAll({ type: 'Text', text: /^Reboot Status$/ })).length).toBe(1)
  await inB.unmount()

  // B's .rbtrc goes: no project, and the band draws nothing.
  projects = []
  await $.tool.call({ tool: 'Bash', command: 'uv run rbt dev run' })
  await wait(50)
  await $.tool.call({ tool: 'Bash', command: 'uv run rbt dev run' })
  await wait(50)
  const none = await mount()
  expect(await none.findAll({ text: /Reboot/ })).toEqual([])
})

test('the poll runs on one interval, and stops when the session ends', async ($, on) => {
  const clock = mock.clock(on)
  // The engine beneath: the session starts and ends, the command registers.
  on('command.register', () => ({ value: { command: 'reboot-progress' } }) as never)
  on('session.start', ($, e) => ({ cwd: (e as { cwd: string }).cwd }) as never)
  on('session.end', ($, e) => ({ sessionId: (e as { sessionId: string }).sessionId }) as never)
  let polls = 0
  on('session.cwd', () => ({ value: '/w/app' }) as never)
  on('fs.exists', ($, e) => ({ value: (e as { path: string }).path === '/w/app/.rbtrc' }) as never)
  on('fs.read', () => ({ value: '' }) as never)
  on('process.run', ($, e) => {
    // One process list per poll: the parents' list beside it is not counted.
    const argv = (e as { argv: string[] }).argv
    if (argv[0] === 'ps' && argv[2] === 'pid=,command=') polls++
    return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
  })
  const start = { cwd: '/w/app', surface: 'terminal', isInteractive: true } as never

  await $.session.start(start)
  await clock.advance(2500)
  // A second start (a reload, say) replaces the first interval.
  await $.session.start(start)
  await clock.settle()
  const started = polls
  await clock.advance(3000) // the first interval's time: it no longer polls
  expect(polls).toBe(started)
  await clock.advance(2000) // the second's
  expect(polls).toBe(started + 1)

  await $.session.end({ reason: 'other', sessionId: 's1', resume: {} } as never)
  const ended = polls
  await clock.advance(20_000)
  expect(polls).toBe(ended)
})

test("a store that rejects the deploy's read once is asked again at the next poll, then no more", async ($, on) => {
  const clock = mock.clock(on)
  // The engine beneath: the session starts and ends, the command registers.
  on('command.register', () => ({ value: { command: 'reboot-progress' } }) as never)
  on('session.start', ($, e) => ({ cwd: (e as { cwd: string }).cwd }) as never)
  on('session.end', ($, e) => ({ sessionId: (e as { sessionId: string }).sessionId }) as never)
  let asked = 0
  on('session.cwd', () => ({ value: '/w/app' }) as never)
  on('fs.exists', ($, e) => ({ value: (e as { path: string }).path === '/w/app/.rbtrc' }) as never)
  on('fs.read', () => ({ value: '' }) as never)
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '' } }) as never)
  on('store.get', ($, e, next) => {
    const key = (e as { key: string }).key
    if (key !== 'deploy:/w/app') return { value: null } as never
    asked++
    // Beneath the test's hooks the bottom one rejects.
    return asked === 1 ? next(e) : ({ value: null } as never)
  })

  await $.session.start({ cwd: '/w/app', surface: 'terminal', isInteractive: true } as never)
  await clock.settle()
  expect(asked).toBe(1)

  await clock.advance(5000)
  expect(asked).toBe(2)

  await clock.advance(5000)
  expect(asked).toBe(2)
})

test("a background test run's output over 4 MiB still says how far it is", async ($, on) => {
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box } = $.ui.resolve(e)

    return h(Box, {}) as never
  })
  on('clock.now', () => ({ value: 1000 }) as never)
  on('session.cwd', () => ({ value: '/w/app' }) as never)
  on('fs.exists', ($, e) => ({ value: (e as { path: string }).path === '/w/app/.rbtrc' }) as never)
  // The output file is too big to read whole: the read rejects.
  on('fs.read', ($, e, next) => ((e as { path: string }).path === '/tmp/t1.output' ? next(e) : ({ value: '' } as never)))
  on('ui.status', () => ({ value: undefined }) as never)
  on('process.run', ($, e) => {
    const argv = (e as { argv: string[] }).argv
    const stdout =
      argv[0] === 'tail' && argv.at(-1) === '/tmp/t1.output'
        ? 'tests/web_test.py ..........  [ 42%]\n'
        : argv[0] === 'ps'
          ? '  9 /w/app/.venv/bin/python /w/app/.venv/bin/pytest -q'
          : ''
    return { value: { exitCode: 0, stdout, stderr: '' } } as never
  })
  on('tool.call', ($, e) => {
    const isTests = /pytest/.test(String((e as { command?: string }).command))
    return { result: {}, text: isTests ? 'Command running in background with ID: t1\nOutput is being written to: /tmp/t1.output' : 'ok' } as never
  })

  await $.tool.call({ tool: 'Bash', command: 'uv run pytest -q', run_in_background: true } as never)
  // Starting the app polls, which finds the run in ps and reads its output.
  await $.tool.call({ tool: 'Bash', command: 'uv run rbt dev run' })
  await wait(50)

  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: BAND as never })
  expect((await band.findAll({ type: 'Text', text: 'Waiting for the tests to finish: 42% done' })).length).toBe(1)
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a crashed app keeps its API button, marked, with why on hover and in a toast, on ${surface}`, async ($, on) => {
    const toasts: string[] = []
    let isCrashed = false
    const clock = mock.clock(on)
    on('session.start', ($, e) => ({ cwd: (e as { cwd: string }).cwd }) as never)
    on('command.register', () => ({ value: { command: 'reboot-progress' } }) as never)
    on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Box } = $.ui.resolve(e)

      return h(Box, {}) as never
    })
    on('session.cwd', () => ({ value: '/w/app' }) as never)
    on('fs.exists', ($, e) => ({ value: (e as { path: string }).path === '/w/app/.rbtrc' }) as never)
    on('fs.read', () => ({ value: '' }) as never)
    on('ui.status', () => ({ value: undefined }) as never)
    on('ui.toast', ($, e) => {
      toasts.push((e as { text: string }).text)
      return { value: undefined } as never
    })
    on('process.run', ($, e) => {
      const argv = (e as { argv: string[] }).argv
      const stdout =
        argv[0] === 'lsof'
          ? isCrashed
            ? ''
            : 'envoy 8 me 21u IPv4 0x2 0t0 TCP *:9991 (LISTEN)'
          : argv[0] === 'ps' && argv[2] === 'pid=,command='
            ? '  7 /w/app/.venv/bin/python /w/app/.venv/bin/rbt dev run --no-chaos\n  8 /bin/envoy -c /tmp/x/envoy.yaml'
            : argv[0] === 'ps'
              ? '  7 1\n  8 7'
              : argv[0] === 'tail' && argv.at(-1) === '/tmp/d1.output'
                ? [
                    'Application is serving traffic ...',
                    'Application modified; restarting ... ',
                    'Traceback (most recent call last):',
                    '  File "/w/app/backend/src/main.py", line 12, in <module>',
                    'NameError: name \'Guest\' is not defined',
                    'Application exited unexpectedly (with exit status 1) ... waiting for modification',
                  ].join('\n')
                : ''
      return { value: { exitCode: 0, stdout, stderr: '' } } as never
    })
    on('tool.call', () => ({ result: {}, text: 'Command running in background with ID: d1\nOutput is being written to: /tmp/d1.output' }) as never)

    // The backend, sent to the background, serves; then the app crashes.
    await $.session.start({ cwd: '/w/app', surface, isInteractive: true } as never)
    await $.tool.call({ tool: 'Bash', command: 'uv run rbt dev run --no-chaos', run_in_background: true } as never)
    await clock.settle()
    const serving = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    expect((await serving.findAll({ type: 'Text', text: /^ ?Opens the app’s API: http:\/\/localhost:9991\/$/ })).length).toBe(1)
    await serving.unmount()

    isCrashed = true
    await clock.advance(5000)
    await clock.settle()
    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: BAND as never })
    const why = "NameError: name 'Guest' is not defined (backend/src/main.py:12)"
    expect((await band.findAll({ type: 'Text', text: `● ` })).length).toBe(1)
    expect((await band.findAll({ type: 'Text', text: new RegExp(`The API is down: ${why.replace(/[()]/g, '\\$&')}$`) })).length).toBe(1)
    expect(toasts).toContain(`Reboot API down: ${why}`)
  })
}
