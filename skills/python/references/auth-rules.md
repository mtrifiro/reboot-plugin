---
title: The Authorizer's Rules, `allow()`, `deny()`, `allow_if` and the Built-in Predicates
impact: HIGH
impactDescription: All non-trivial authorization is composed from `allow_if` and predicates, the three shipped ones or your own; `allow()` is for genuinely public endpoints, never to silence dev-mode warnings or get tests past `PermissionDenied`
tags: auth, allow, deny, allow_if, predicate, all, any, composition, has_verified_token, is_app_internal, state_id_is_user_id, authorizer, rule
summary: "`allow()` makes a method public; `allow_if(all=[...])` or `allow_if(any=[...])`, never both or nested; token predicates alone deny nested calls."
step: auth
applies: [mcp-ui, web-app, backend-only]
always: false
list: path
verified: 1.6.0
docs: ""
---

# The Authorizer's Rules: `allow()`, `deny()`, `allow_if` and the Built-in Predicates

## When you are here

Writing what an `authorizer()` returns, or `allow()` looks like the fix
for a `PermissionDenied` test: a fixed `allow()` or `deny()`, each with
one narrow use and neither a default, or predicates combined with
`allow_if(...)`, from the three shipped ones or your own
(`auth-custom-predicates.md`).
When rules are required, per mode, and per-method rules:
`servicer-authorizer.md`.

## Do this

### `allow()` and `deny()`: narrow uses, not defaults

- Write the real rule **before the tests**: `rbt dev` allows (with a
  warning) calls to a servicer with no `authorizer()`; the `Reboot()` harness
  and production deny them (`servicer-authorizer.md`). Under `oauth=` every
  caller has a verified identity (`dev-{hash}` under `Development()`), so
  `allow_if(...)` works from day one.
- `allow()` only for a deliberately public, anonymous endpoint: health
  check, public catalog read, sign-up.
- `deny()` only to switch a method off without removing it (deprecated
  endpoint).

```python
from reboot.aio.auth.authorizers import allow, deny


class StatusServicer(Status.Servicer):
    def authorizer(self):
        return allow()          # a constructed rule, not `allow`


class LegacyServicer(Legacy.Servicer):
    def authorizer(self):
        return deny()
```

- One method `allow()` / `deny()`, the rest a real rule:
  `<Type>.Authorizer(<method>=allow(), _default=...)` (`servicer-authorizer.md`).
- Everything else gets `allow_if(...)` (below) over the shipped predicates
  or your own (`auth-custom-predicates.md`).

| Outcome | Meaning |
| --- | --- |
| `Ok` | Allow. `allow()` always returns it. |
| `Unauthenticated` | No valid identity; caller should retry with credentials. |
| `PermissionDenied` | Identity fine but not allowed. `deny()` always returns it. |

### Compose predicates with `allow_if(all=...)` / `allow_if(any=...)`

Pass exactly one keyword: `all=[...]` (every predicate `Ok`) or `any=[...]`
(at least one `Ok`).

```python
from reboot.aio.auth.authorizers import (
    allow_if, has_verified_token, is_app_internal, state_id_is_user_id,
)


def authorizer(self):
    # Authenticated AND an app condition; cheap check first.
    return allow_if(all=[has_verified_token, my_predicate])


def authorizer(self):
    # The owner, OR any in-app call (initialize, scheduled work, servicers).
    return allow_if(any=[state_id_is_user_id, is_app_internal])
```

Evaluation (1.6.0 `AllowIfAuthorizerRule`):

- Predicates run **one at a time, in list order**, never concurrently: for
  `all` and `any` alike.
- `all` returns the first `Unauthenticated` / `PermissionDenied`; later
  predicates may assume earlier ones returned `Ok` (put one reading
  `context.auth.user_id` after `has_verified_token`). Cheap,
  identity-establishing predicates first.
- `any` returns the first `Ok`; else `PermissionDenied` if any predicate
  returned it, otherwise `Unauthenticated`. Clients use this to choose
  "sign in" vs "forbidden".

`context.app_internal` is true in every nested call (other servicer,
`initialize`, scheduled work, the framework's `User.set_claims`), so
`any=[is_app_internal, <user predicate>]` fits a type other actors call.
The stdlib `OrderedMapServicer` defaults to `allow_if(all=[is_app_internal])`.

### The built-in predicates

`reboot.aio.auth.authorizers` ships three; each takes keyword args and
returns `Ok`, `Unauthenticated`, or `PermissionDenied`. 1.6.0 bodies:

```python
def has_verified_token(*, context: ReaderContext, **kwargs):
    if context.auth is None:
        return Unauthenticated()
    return Ok()


def is_app_internal(*, context: ReaderContext, **kwargs):
    if context.app_internal:
        return Ok()
    return PermissionDenied()


def state_id_is_user_id(*, context: ReaderContext, **kwargs):
    if context.auth is None or context.auth.user_id is None:
        return Unauthenticated()
    if context.auth.user_id == context.state_id:
        return Ok()
    return PermissionDenied()
```

- **`has_verified_token`** valid token; does **not** check the user is
  registered with the app. Baseline gate:
  `allow_if(all=[has_verified_token, can_access])`.
- **`is_app_internal`** call from inside the app (servicer, `initialize`,
  scheduled work); external clients always get `PermissionDenied`. Gate for
  internal helpers; `OrderedMap` defaults to `allow_if(all=[is_app_internal])`.
- **`state_id_is_user_id`** state ID equals caller's `user_id`, for actors
  that *are* a user. Implies `has_verified_token`.

```python
allow_if(all=[is_app_internal])                       # internal-only
allow_if(all=[has_verified_token])                    # any signed-in caller
allow_if(all=[state_id_is_user_id])                   # only the owner
allow_if(any=[state_id_is_user_id, is_app_internal])  # owner + background work
allow_if(any=[is_app_internal, has_verified_token])   # internal or signed in
```

### Self-scheduled workflows need `is_app_internal`

A workflow scheduled on the **same actor**
(`self.ref().schedule().<workflow>(context)`) runs app-internally with no
bearer token, even when a user's transaction scheduled it:

```python
# WRONG: owner-only. Called by alice, `place` schedules `pay`, which runs
# without a token: it gets `Unauthenticated` and `place` is aborted.
def authorizer(self):
    return allow_if(all=[state_id_is_user_id])

async def place(self, context: TransactionContext, request):
    await self.ref().schedule().pay(context)

# RIGHT: the owner OR an internal call.
def authorizer(self):
    return allow_if(any=[state_id_is_user_id, is_app_internal])
```

`any=[state_id_is_user_id, is_app_internal]` is the canonical rule for
user-owned actors with background work.

## Never

- `return allow`: the function, not a rule. `return allow()`.
- `allow()` on every servicer to silence the `rbt dev` missing-authorizer
  warning: the warning is the TODO list for real rules.
- `allow()` "for now, tighten before shipping": it survives into production.
- `allow()` because "there's no auth yet": wire identity:
  `Application(oauth=OAuth(provider=OAuthProviderByEnvironment(dev=Development(), prod=...)))`
  identifies every caller in dev and prod; an app on `token_verifier=...`
  writes rules once the verifier is wired, no later than the first harness test.
- `allow()` for "methods only called from inside the app": every Reboot
  method is internet-reachable; use `allow_if(all=[is_app_internal])`.
- `allow()` "to make the example work" in examples, tutorials, or
  scaffolding: the example is what gets copied.
- `allow()` to get tests past `PermissionDenied`: omitting `authorizer()`
  fails too (harness denies). Impersonate:
  `await rbt.create_external_context_as(name, user_id)`; `app_internal=True`
  contexts for internal paths; web apps keep their production
  `token_verifier=...` (`testing-harness.md`, "Test Against the Real
  Authorizers").
- Subclassing each servicer in tests to override `authorizer()` with
  `allow()`: the app's authorization goes untested.
- `deny()` for "only other servicers may call this": it blocks **every**
  caller, app-internal included. Use `allow_if(all=[is_app_internal])`.
- `allow_if(all=[...], any=[...])`: asserts
  ``Exactly one of `all` or `any` must be passed``.
- `allow_if(any=[is_app_internal, allow_if(all=[a, b])])`: rules do not
  nest (an `AuthorizerRule` is not a predicate; `mypy` rejects it). Write
  one predicate combining `a` and `b` (`auth-custom-predicates.md`).
- Read a `PermissionDenied` from `allow_if(any=[is_app_internal,
  has_verified_token])` as "signed in but forbidden". `is_app_internal`
  returns `PermissionDenied` to every external caller, so anonymous callers
  never get `Unauthenticated` and never learn to sign in. When it matters,
  use one predicate:

  ```python
  import rbt.v1alpha1.errors_pb2 as errors

  def internal_or_signed_in(*, context, **kwargs):
      if context.app_internal:
          return errors.Ok()
      if context.auth is None:
          return errors.Unauthenticated()
      return errors.Ok()
  ```

- An expensive predicate (one that reads another actor) before
  `has_verified_token` in `all=[...]`: it runs for unauthenticated callers.
- `has_verified_token` or `state_id_is_user_id` alone on a servicer that
  other servicers call: a nested call carries **no** `context.auth`, so
  both return `Unauthenticated`. Add `is_app_internal` in `any=[...]`
  (`servicer-authorizer.md` § Never).
- Treat `has_verified_token` as "is a user of this app": it only checks
  the token.

## Limits

- `allow()` / `deny()` ignore `context`, `state`, `request`; decision is fixed.
- One `authorizer()` per servicer, covering every method unless it returns
  `<Type>.Authorizer(...)` with per-method rules.
- One level of composition per `allow_if`; anything more is a custom predicate.
- `is_app_internal` never returns `Unauthenticated`; in `any=[...]` its
  `PermissionDenied` masks another's `Unauthenticated` (Never, above).
- `state_id_is_user_id` compares strings exactly; key actors by the
  provider-issued user ID.

## Scales as

- Each predicate that reads another actor adds one reader call per
  authorized call; only short-circuiting skips it.
- The three shipped predicates read only `context`; none makes a call.

## Errors you will see

| Error text (stable prefix) | Meaning | Fix |
| --- | --- | --- |
| ``Exactly one of `all` or `any` must be passed`` | Both or neither keyword given | Pass one of `all=` / `any=` |

`PermissionDenied`, `Unauthenticated` and `IS MISSING AUTHORIZATION`: see
`servicer-authorizer.md`.

## See also

- [`servicer-authorizer.md`](servicer-authorizer.md), when rules are required, per-method rules, tokenless call paths
- [`auth-custom-predicates.md`](auth-custom-predicates.md), predicates beyond these three, combining checks in one
- [`testing-harness.md`](testing-harness.md), impersonating users in tests
