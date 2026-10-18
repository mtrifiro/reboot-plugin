---
title: Use `initialize` for First-Run Setup and Seeding
impact: HIGH
impactDescription: Singletons and seeded state need an explicit creation path; a bare call in `initialize` runs once in the application's lifetime, not once per boot; a naive seed (one transaction per record, gathered concurrently, bare calls in a loop) hangs, stalls silently or takes minutes, and a full production seed in every test dominates the suite
tags: initialize, InitializeContext, create, singleton, bootstrap, idempotently, alias, migration, backfill, app_internal, seeding, seed, bulk, batch, fixture, OrderedMap, entries, expunge, effect-validation
summary: "`initialize` runs each call once ever; migrations need new aliases; failures retry forever; seed sequentially in aliased batches."
step: servicer
applies: [mcp-ui, web-app, backend-only]
always: false
verified: 1.6.0
docs: ""
---

# Use `initialize` for First-Run Setup and Seeding

## When you are here

Actors must exist before the first request (singleton, shared index,
catalog), persisted state needs a one-off change, or a catalog, demo
data or a realistic dev dataset is loaded from `initialize` and test
fixtures. `Application(initialize=...)` takes an optional `async`
callback run with an `InitializeContext` on every start; each call it
makes runs once in the application's lifetime. Allowed changes to
persisted state: [`api-schema-evolution.md`](api-schema-evolution.md).
Stop/expunge/restart: [`../../run/SKILL.md`](../../run/SKILL.md).

## Do this

### First-run setup, keyed once for the application's lifetime

From [`reboot-bank-pydantic`](https://github.com/reboot-dev/reboot-bank-pydantic) `backend/src/main.py`:

```python
from reboot.aio.applications import Application
from reboot.aio.external import InitializeContext
from bank.v1.bank_rbt import Bank

SINGLETON_BANK_ID = 'SVB'


async def initialize(context: InitializeContext):
    await Bank.create(context, SINGLETON_BANK_ID)


async def main():
    await Application(
        servicers=[AccountServicer, BankServicer],
        initialize=initialize,
    ).run()
```

**Keying.** Every mutating call gets a persisted idempotency key, from
`(actor, method)` with no alias, seeded per application (a constant
under `rbt dev`, the application ID on Reboot Cloud; 1.6.0 source). The
first boot executes; later boots return the stored response without
running the body, so the `Bank.create` above is safe to leave. Hence:

- **Same method on the same actor twice**: give BOTH calls a distinct
  `.idempotently("alias")` (or explicit `key=`):
  `await hello.idempotently("Greeting").send(context, message="Hi!")`,
  then `hello.idempotently("Follow-up").send(...)`.

- **A migration or backfill is a new alias, not a new boot.** Editing
  the body, restarting or redeploying never re-runs a used key: a
  backfill whose first run did nothing (data not there yet, or a
  half-deployed build ran it) is done for good: no effect, no error, no
  log; it isn't failing, it isn't called (cineloop, 1.4.1; key
  derivation confirmed in 1.6.0 source). Use a versioned alias; bump the
  suffix to run again:

  ```python
  async def initialize(context: InitializeContext):
      await Bank.create(context, SINGLETON_BANK_ID)
      # Runs once. Rename to "ledger-backfill-v3" to run it again.
      await Admin.ref(ADMIN_ID).idempotently(
          "ledger-backfill-v2"
      ).backfill(context)
  ```

  The alias decides *whether* the body runs; the method's guard
  (`if self.state.sale_count > 0: return`) decides *what* it does and
  makes re-running safe. Log what it found ("48 showings scanned, 11
  prior sales found"). Ship a new index or counter over existing data
  with its backfill in the same change (cineloop, 1.4.1).

- **Every boot** (e.g. refreshing a config actor from code):
  `.always()` opts out of the key, as the framework's own `initialize`
  does for its `Application` singleton (1.6.0 source).

**Implicit constructor on first write.** A type with no `factory=True`
method is constructed by its first writer call, no `create` needed:
`await ChatRoom.ref(EXAMPLE_STATE_MACHINE_ID).send(context, message="Hello, World!")`.
With a declared factory (`Writer(... factory=True ...)` or
`Transaction(... factory=True ...)`), call `Service.create(context, id)`
or `Service.<CtorMethod>(context, id, ...)` explicitly.

**Identity.** By default no bearer token: the caller is the application,
so `is_app_internal()` holds and `context.app_internal` is true in
called methods. `Application(initialize_bearer_token=...)` runs the
whole hook under one token instead (1.6.0 source).

### Seed data in batches, sequentially, with aliases

- **One function, size as parameters**: `initialize` passes production
  values, tests a fraction.
- **One transaction per batch**: it creates its actors and adds them to
  the shared index with one bulk `insert(entries=...)`.
- **Batches one at a time**, each call with an **alias built from the
  batch's contents**.

`backend/src/seed.py`:

```python
from reboot.aio.external import ExternalContext
from chain.v1.chain_rbt import Chain

CHAIN_ID = "chain"


async def seed_chain(
    context: ExternalContext,
    *,
    theaters: int,
    seats_per_row: int,
    batch_size: int = 20,
) -> None:
    await Chain.create(context, CHAIN_ID)
    chain = Chain.ref(CHAIN_ID)
    ids = [f"theater-{n:03d}" for n in range(theaters)]
    for start in range(0, len(ids), batch_size):
        batch = ids[start:start + batch_size]
        # Same method on the same actor each iteration: each needs its own
        # alias; built from the ids, it lets a restarted seed skip landed batches.
        await chain.idempotently(f"add-theaters-{batch[0]}").add_theaters(
            context, theater_ids=batch, seats_per_row=seats_per_row,
        )
```

`backend/src/main.py`:

```python
async def initialize(context: InitializeContext):
    await seed_chain(context, theaters=12, seats_per_row=20)
```

The batch transaction in `ChainServicer`:

```python
from reboot.std.collections.ordered_map.v1.ordered_map import OrderedMap
from reboot.std.item.v1.item import Item


async def add_theaters(
    self, context: TransactionContext, request: Chain.AddTheatersRequest,
) -> None:
    for theater_id in request.theater_ids:
        # Distinct actors: no alias needed.
        await Theater.create(
            context, theater_id, seats_per_row=request.seats_per_row,
        )
    # One bulk insert per batch, not one insert per theater.
    await OrderedMap.ref(self.state.theater_index_id).insert(
        context,
        entries={tid: Item(bytes=tid.encode()) for tid in request.theater_ids},
    )
```

### Demo data, in development only

A believable dataset makes every view show something the first time it
opens. Seed it only under `rbt dev`:

```python
from reboot.run_environments import running_rbt_dev


async def initialize(context: InitializeContext):
    if running_rbt_dev():  # false in tests, `rbt serve` and Reboot Cloud
        await seed_demo(context, rooms=12, guests=8)
```

`running_rbt_dev()` is true under `rbt dev run` and false under the test
harness (observed at 1.6.0); scenarios seed what each needs themselves.

Tests call the same function smaller:
`await seed_chain(self.rbt.create_external_context(name="seed", app_internal=True), theaters=2, seats_per_row=5)`
(fixtures and `app_internal=True`: [`testing-harness.md`](testing-harness.md)).
Assert against seed constants (`LAB_SHOWINGS`), not literals (`48`).

## Never

- **Creating singletons in a Servicer's `__init__`** (`Bank.create(...)`
  there): Servicers are created lazily on first reference, with no
  context.
- **Expecting a bare call to run again next boot** use a versioned
  alias (above).
- **Trusting a replayed call's response** it describes the first
  boot; ask a reader what is new (`patterns-idempotency.md` § Never).
- **Recomputing seed-time values in a migration.** "Today at 14:00"
  differs on migration day while seeded actors keep the old value.
  Build payloads from persisted state or never-changing inputs
  (showtime, 1.4.1).
- **Calling an explicit constructor again expecting a no-op**
  (`rpc-calls.md` § Never). A bare `create` in `initialize`
  is safe on later boots only because its persisted key replays first.
- **A bare `.spawn()` from `initialize`.** It raises
  `IdempotencyRequiredError` (observed at 1.6.0). Write
  `ref.idempotently(alias="consumer").spawn()...`; the alias also stops
  each boot starting another copy of a long-running loop.
- **Person-level rules on seeded actions.** Seeds are the application,
  so "the approver must not be the proposer" never passes; add an
  explicit `context.app_internal` exemption with a why-comment
  (student-system, 1.5.0). Every type `initialize` or other actors call
  needs `allow_if(any=[<user rule>, is_app_internal])`; a miss fails at
  the first call from that path, not at startup.
- **Raising out of `initialize` expecting the error to surface**
  (Limits).
- **Concurrent seeding transactions** (`asyncio.gather` over batches,
  `asyncio.Semaphore(12)`): transactions sharing actors (index, parent,
  term) queue on each other's locks. Twelve concurrent bulk imports
  stalled indefinitely at 0-2% CPU, nothing logged; sequentially each
  took five to seven seconds (student-sor, 1.5.0). With no reads inside
  and a fixed lock order, four at a time still ran at one-sixth of
  sequential throughput.
- **A shared actor called in a loop without a per-iteration alias**
  (registering N theaters with one chain): e.g.
  `chain.idempotently(f"reg-{theater.id}").register_theater(...)`.
  Creating N distinct actors needs none (cineloop, 1.4.1).
- **Aliases from values that change between runs** (wall clock, random)
: a restarted seed can't resume; use the record's id or date.
- **One transaction per record** ~3,600 calls at ~1.5 s each in dev,
  unfinished after five minutes (student-sor, 1.5.0).
- **Hundreds of creates and one shared `OrderedMap` in one
  transaction** (Limits).
- **A big `list[Entity]` inline on an actor the seed keeps writing** every write re-serializes it (8,878 records rewritten per progress
  update, client-portal). Unbounded collections go in an `OrderedMap`;
  a domain-bounded list (200 seats on one showing) can stay inline
  ([`state-collections.md`](state-collections.md)).
- **The full production seed in every test** only in the few
  (merged) tests asserting production size; others seed the minimum
  through an `app_internal=True` context (showtime, cineloop).
- **Seeding through a user context in a test** `initialize`-only
  methods are usually internal-only (`PermissionDenied`); use
  `rbt.create_external_context(name=..., app_internal=True)`.
- **Debugging dev state that lived through incompatible designs** expunge and reseed (`lifecycle-rbtrc.md` § Never).

## Limits

- **A failing `initialize` is retried forever** with backoff; the only
  sign is a log warning, and `Reboot().up(...)` never returns, so the
  suite looks hung. Exception: an `InputError` such as
  `IdempotencyRequiredError` propagates, not retried (1.6.0 source).
- A retry gets a fresh context; completed calls replay stored results.
- With several replicas, only replica 0 runs `initialize` (1.6.0 source).
- One identity for the whole hook: none (app-internal) or
  `initialize_bearer_token`; no per-call users.
- A key covers one `(actor, method, alias)`; reusing an alias for a
  different actor or method is an error (below).
- **No documented transaction size ceiling, but one is reachable**: 138
  creates plus inserts into one shared `OrderedMap` worked; 360 hung the
  app at startup, the log filling with lock waits, no error
  (reboot-air, 1.4.1). Keep batches to tens of creates.
- A per-actor lock wait gives up after 30 s and retries
  (`LOCK_ACQUIRE_DEADLINE_DEFAULT`, 1.6.0 source): an oversized or
  contended seed loops on lock waits rather than failing.
- **Seeding `User` actors has no public API**; use the semi-private
  `await UserServicer._authenticated(context, state_id=user_id)`: on
  the servicer class (`User._authenticated` doesn't exist); idempotent
  via a fixed key, safe from `initialize` (1.6.0 source).
- A seed from `initialize` can't act as a user (one identity for the
  whole hook, above).
- `rbt dev expunge` without `--yes` blocks forever with no terminal.
- A long seed goes quiet: the effect-validation `Re-running` line
  prints once per method, then is silenced for five minutes
  (student-sor, 1.5.0). Measure progress from state (`rbt inspect`), not
  the log.

## Scales as

- Each mutation is a full runtime call, re-run by dev effect
  validation; seeds over a few dozen calls: below.
- `rbt dev run`, validation on: a four-hop transaction (two reads, one
  create, one `OrderedMap` insert) ~1.5 s (student-sor, 1.5.0).
- **Effect validation roughly doubles mutation latency** (~10.6 s →
  5.7 s, ~1.9 s → 1.4 s disabled; bluesky, team memo). Large seeds:
  `rbt dev run --effect-validation=disabled` (`enabled`, `quiet`,
  `disabled`; default `quiet`); harness:
  `rbt.up(..., effect_validation=EffectValidation.DISABLED)` (1.6.0
  source). With it on, `Re-running method X.Create to validate effects`
  per seeded create is normal.
- One sequential redesign, validation disabled: 193 admits at ~one per
  second, then ~6 s per bulk student import, ~15 minutes total on an
  M-series laptop; a mid-seed restart resumed via the aliases
  (student-sor, 1.5.0).
- Harness tests have a ~2 s floor; a full production seed added ~30 s
  each. A parameterized seed cut one suite from 7m50s to 3m52s. Compare
  fixtures with `pytest --durations` on one trivial test each
  (cineloop, 1.4.1).

## Errors you will see

| Error text (stable prefix) | Meaning | Fix |
| --- | --- | --- |
| `ValueError: To call '...' of '...' more than once using the same context an idempotency alias or key must be specified` | Same method called twice on one actor in `initialize` (e.g. a seeding loop on a shared actor) | Distinct `.idempotently("alias")` per call; in a loop `.idempotently(f"...-{id}")` |
| `ValueError: Idempotency key for ... is being reused _unsafely_` | One alias or key used for two different calls | One alias per distinct call |
| `IdempotencyRequiredError: Calls to mutators from within your initialize function must use idempotency` | A mutation, typically a bare `.spawn()`, had no key | `ref.idempotently(alias=...)` before the call |
| `initialize for application '...' failed with ...; will retry after backoff ...` | `initialize` raised; retried forever. Usually why `rbt.up()` hangs | Fix the named exception |
| `StateAlreadyConstructed` | Explicit constructor on an existing actor; observed after an ordinary dev restart at 1.4.1, the hook then retrying forever | Leave the bare `create` to its persisted key; if it persists, probe with a reader before creating |
| `AssertionError: Transaction '<id>' missing for state type '<type>'`, then `cygrpc` errors from `Participant/Abort` | Several calls at once on one context (`asyncio.gather` in `initialize`) | One call at a time per context, or a context per concurrent caller |
| `PermissionDenied` (on a seed call in a test) | Internal-only method called with a user context | Seed through `create_external_context(..., app_internal=True)` |
| `database.cc Check failed` | Dev state from an incompatible earlier design | Stop the app, run `rbt dev expunge --application-name=<name> --yes`, reseed |
| `is presumed deadlocked with it; aborting so that the older transaction proceeds` | Concurrent transactions contending for the same actors; at 1.6.0 also every sequential `initialize` transaction against its own previous run, about 2.5 s each, then succeeding | Seed sequentially, through bulk methods (one transaction per record group) |

## See also

- [`api-schema-evolution.md`](api-schema-evolution.md): which persisted-state changes are allowed
- [`patterns-idempotency.md`](patterns-idempotency.md): aliases, keys, uncertain mutations
- [`stdlib-ordered-map.md`](stdlib-ordered-map.md): bulk `insert(entries=...)`
