/** The band's first row: the last finished task and the current one. */
export type Activity = { justCompleted: string | null; now: string }

/** Where a deploy is: `rbt cloud up`'s stages, the revision starting, the frontend's publish, and how each ended. */
export type DeployStage =
  | 'checking'
  | 'build'
  | 'push'
  | 'rollout'
  | 'starting'
  | 'publish'
  | 'live'
  | 'deployed'
  | 'published'
  | 'failed'

/** The latest deploy, and the deployed URLs the band's buttons open. */
export type Deploy = {
  stage: DeployStage
  /** What started it: `rbt cloud up` itself, a project's `scripts/deploy.sh`, or `wrangler`; absent on a deploy stored before this was kept. */
  source?: 'up' | 'script' | 'publish'
  /** When the deploy started, for the time the band shows. */
  startedAt: number
  /** When it reached its stage, for how long a revision may take to start. */
  stageAt: number
  revision: number | null
  /** The Reboot Cloud app's URL (`https://<id>.<cell>.rbt.cloud:9991`). */
  apiUrl: string | null
  /** The published frontend's URL. */
  siteUrl: string | null
  failure: string | null
}

/** A test run while it goes: when it was first seen, where its output is written, and how far it is. */
export type TestRun = {
  /** The run's command from the test runner on (`pytest tests -q -k transfer`), which tells a new run from the same one. */
  command: string
  startedAt: number
  /** When a poll last saw it, so it is dropped once gone from `ps` for two polls. */
  seenAt: number
  /** A background run's output file (from its Bash result); null for a run in the foreground. */
  outputPath: string | null
  /** How far it is, from its output's `[ 42%]` or `[12/40]`; null when the output doesn't say. */
  percent: number | null
  /** How many tests failed so far. */
  failed: number
}

declare module 'claude-code' {
  interface PluginState {
    'reboot-progress': {
      /** Whether Reboot work is in view: a Reboot skill ran or a /reboot: command was typed. */
      isRebootWork: boolean
      isHidden: boolean
      root: string | null
      /** The dashboard, front-end and API links, while each serves. */
      links: { dashboard: string | null; app: string | null; api: string | null }
      /** The API while `rbt dev run` runs and it doesn't serve: starting, or down and why. */
      apiTrouble: { state: 'starting' | 'down'; reason: string | null; url: string } | null
      /** The output file of the `rbt dev run` this session sent to the background. */
      devRunOutput: string | null
      /** What just finished and what is being worked on now. */
      activity: Activity | null
      /** Whether a turn is running: session state, so a reload mid-turn keeps it. */
      isTurnActive: boolean
      /** Whether the project serves MCP (`frontend/mcp`), so its Reboot Cloud URL is an MCP server. */
      isMcp: boolean
      /** The test run going, so the band shows how far it is rather than Idle; null when none. */
      testRun: TestRun | null
      /** Whether the turn waits on a test run in the foreground (a Bash call running it). */
      isAwaitingTests: boolean
      /** The latest deploy. */
      deploy: Deploy | null
      /** The deployed links the buttons open: only ones that answered a check (`checkLinks`). */
      deployedLinks: { cloud: string | null; site: string | null }
      /** The clock at the latest poll, so a running deploy's time redraws. */
      clock: number
    }
  }
}
