---
title: Call Actors, Refs, Methods and Constructors
impact: HIGH
impactDescription: Wrong ref construction hits nonexistent actors, aborts readers with `StateNotConstructed` or raises `MixedContextsError`; a writer called from a WriterContext raises TypeError; a dict or wrong model in the request slot raises a bare AssertionError mypy does not catch; a constructor called through `.ref(...)` fails with `AttributeError`, a second call aborts `StateAlreadyConstructed`, and a broad `except <X>Aborted` hides timeouts
tags: rpc, ref, actor, identity, state_id, call, kwargs, context, Context, await, constructor, create, factory, StateNotConstructed, StateAlreadyConstructed, MixedContextsError, get-or-create, Aborted, TypeError, AssertionError, TypedDict, deadlock, existence check
summary: "`self.state_id` raises; writers can't call writers; identity doesn't travel; missing actors abort readers; `<X>.<ctor>(context, id, ...)` twice aborts."
step: servicer
applies: [mcp-ui, web-app, backend-only]
always: false
list: path
verified: 1.6.0
docs: ""
---

# Call Actors: Refs, Methods and Constructors

## When you are here

You need a handle on an actor, possibly your own, to call a method on
it, to ask whether it exists, or to bring it into existence with its
`factory=True` constructor, from a servicer, `initialize`, a test or an
external client. The constructor's body: `servicer-constructor.md`;
fan-out over many ids: `rpc-forall.md`; calls from a workflow and their
idempotency: `servicer-workflow-calls.md`.

## Do this

### Get a ref

`Service.ref(id)` returns a typed handle (a `WeakReference`) to the
actor with that string ID; it is cheap, touches no storage, and does
**not** create the actor.

```python
from chat_room.v1.chat_room_rbt import ChatRoom

chat_room = ChatRoom.ref("reboot-chat-room")
await chat_room.send(context, message="Hello!")
```

### Your own actor and its ID

A servicer has no `self.state_id`:

| Context                                                  | Get the actor's state ID via |
| -------------------------------------------------------- | ---------------------------- |
| `ReaderContext` / `WriterContext` / `TransactionContext` | `self.ref().state_id`        |
| `WorkflowContext`                                        | `context.state_id`           |

`self.ref()` also schedules the servicer on itself:
`await self.ref().schedule(when=timedelta(seconds=1)).interest(context)`.

### IDs are caller-supplied strings

Any string the caller chooses: a semantic key (account ID, room name),
one derived from the parent (`f"{self.ref().state_id}-accounts"`, no
stored field, always re-derivable), or a UUID minted once and stored
(`self.state.account_ids_map_id = str(uuid4())`; an `OrderedMap` is
constructed implicitly on its first `insert`).

Minting `uuid4()` in a writer, transaction or constructor and storing
it in the same call is safe: dev-mode effect validation runs the body,
aborts it (discarding every effect, including actors a transaction
constructed), reruns and commits only the second run, never comparing
them (1.6.0 source, `maybe_raise_effect_validation_retry`). A random ID
is a bug only where something re-derives it later: a second call that
recomputes it, or a workflow body outside a memoized step.

### "Does this actor exist?"

A reader on a never-constructed actor **aborts** `StateNotConstructed`
for every type, with or without a `factory=True` constructor (1.6.0
source). Probe by catching the reader's `<Method>Aborted`:

```python
from rbt.v1alpha1.errors_pb2 import StateNotConstructed


async def airport_exists(context, iata: str) -> bool:
    try:
        await Airport.ref(iata).details(context)
    except Airport.DetailsAborted as aborted:
        if not isinstance(aborted.error, StateNotConstructed):
            raise
        return False
    return True
```

A writer on a type with no explicit constructor constructs the actor
implicitly; on a type with a `factory=True` constructor it aborts
`StateNotConstructed` (`requires_constructor: true`).

### Call a method: kwargs and a context

`await ref.method(context, **fields)`: context positional, request
fields as kwargs matching the request `Model`; returns the response
`Model` (or `None` for `response=None`).

```python
import asyncio

await account.deposit(context, amount=100)   # reboot-bank example
response = await chat_room.messages(context)  # response.messages

# Independent calls in one transaction run in parallel:
await asyncio.gather(
    from_account.withdraw(context, amount=request.amount),
    to_account.deposit(context, amount=request.amount),
)
```

### Which context may call which method (1.6.0 generated signatures)

| Callee | Callable from |
| --- | --- |
| `Reader` | any: `ReaderContext`, `WriterContext`, `TransactionContext`, `WorkflowContext`, `ExternalContext` |
| `Writer`, `Transaction` | `TransactionContext`, `WorkflowContext`, `ExternalContext` |
| Constructor (`factory=True`) | `TransactionContext`, `WorkflowContext`, `ExternalContext` |
| `Workflow` | `WorkflowContext`, `ExternalContext` (an await spawns it and waits); from `WriterContext` / `TransactionContext` only via `.schedule()` |

- A writer cannot call any writer through a ref, not even its own via
  `self.ref()` (observed at 1.6.0); it mutates `self.state` directly.
  When in doubt, call from a transaction: it can call any method on any
  actor.
- A helper shared across method kinds takes
  `reboot.aio.contexts.Context`, the base of `ReaderContext`,
  `WriterContext`, `TransactionContext` and `WorkflowContext`
  (`ExternalContext` is not a subclass).

### Call a constructor as `Type.<ctor>(context, id, ...)`

Each `factory=True` method is a classmethod on the type under its own
name. Pass the context, the new id, and request fields as kwargs; it
returns `(ref, response)` (`response` is `None` for `response=None`).
Use the returned ref for follow-up calls.

```python
# api/bank/v1/account.py: open=Writer(request=OpenRequest, response=None, factory=True, ...)
# main.py, matches the reboot-bank-pydantic example
# (https://github.com/reboot-dev/reboot-bank-pydantic):
account, _ = await Account.open(context, account_id)
await account.deposit(context, amount=request.initial_deposit)
```

- `Bank.create(context, SINGLETON_BANK_ID)` is the same for a factory
  named `create`; there is no built-in `create`.
- A type with **no** `factory=True` method has no constructor: its
  first writer or transaction call constructs it implicitly.
- A bare constructor call in `initialize` is safe to leave
  (`lifecycle-initialize-hook.md`, "Do this"). A second call on an
  existing actor aborts (Never, below).

## Never

- Assume a reader on a missing actor returns zero-valued state: it
  aborts, so "empty field means unknown" validation fails only in the
  negative-path test. Wrap cross-actor reads in the probe unless the
  caller guarantees existence; decide what a failed decorative lookup
  means (default it) first.
- `self.state_id`: `AttributeError: 'XServicer' object has no
  attribute 'state_id'`. Use `self.ref().state_id` (`context.state_id`
  in a workflow).
- `ChatRoomServicer().send(...)`: servicer instances belong to Reboot;
  call through `ChatRoom.ref(id)`.
- One ref used from two contexts (e.g. `program =
  Program.ref("BS-CS")`, called as the registrar and again as a second
  user): `MixedContextsError` even without concurrency. Keep the ID;
  call `Program.ref(id)` inline per context.
- Expect `Service.create(...)` / a factory on an existing actor to rerun
  its body (the second-constructor-call bullet below). A field added to
  the constructor later is never back-filled on existing actors
  (`InvalidStateRefError: The 'state_id' option must be at least 1
  character(s) long` when used as a ref); allocate lazily:
  `if self.state.x == "": ...`.
- Expect the caller's identity to travel through a ref call from inside
  a servicer: it does not (`servicer-authorizer.md`).
- `await account.deposit(context, DepositRequest(amount=100))`: use
  kwargs. At 1.6.0 a wrapper of the method's own request type
  (`Account.DepositRequest`, i.e. the API module's `DepositRequest`)
  runs and neither mypy nor the runtime rejects it, but the framework's
  own message calls the form wrong, the examples never use it, and the
  slot is typed `Any` for pydantic APIs, so a wrong object passes mypy
  (verified at 1.6.0).
- A `dict` or different model in that slot
  (`deposit(context, {"amount": 1})`): passes mypy, then raises a bare
  `AssertionError` with no message (observed at 1.6.0).
- `deposit(request)` without the context, or a request in the options
  slot: `TypeError: Unexpected use of request type`.
- A writer calling another actor's writer (or its own via `self.ref()`)
: mypy `No overload variant matches argument types "WriterContext",
  ...`; at runtime the `TypeError` in Errors.
- Plain dicts for a `list[Model]` kwarg: the runtime coerces them,
  mypy rejects them (`List item 0 has incompatible type
  "dict[str, Any]"; expected "PassengerAssignment"`, reboot-air-150-06,
  1.5.0). Build the nested `Model` from the API module
  (`api/<pkg>/v1/<name>.py`); `<Type>.<Model>` exists only for request
  and response types.
- Forwarding `**kwargs: dict[str, str]` into a generated method: mypy
  fails every overload; type them as a `TypedDict` (student-sor-15,
  1.5.0).
- Relying on the caller's identity in the callee: a call from a
  servicer is app-internal, `context.auth` is `None`, and anything
  stamped from it (audit entry, owner) is silently dropped
  (reboot-crm-02, 1.6.0). Pass identity as a request field
  (`servicer-authorizer.md` § Never).
- A writer cycle: a transaction on A calls a writer on B while a
  transaction on B calls a writer on A, concurrent requests deadlock
  (`state-actor-decomposition.md` § Never).
- `await Account.ref(account_id).open(context)`: constructors are not
  on the ref. mypy: `"WeakReference" has no attribute "open"`; runtime:
  `AttributeError: 'WeakReference' object has no attribute 'open'`
  (observed at 1.6.0).
- `Lab.create(context, id)` on a type with no `factory=True` method:
  not generated (mypy: `"type[Lab]" has no attribute "create"`,
  showtime-32, 1.4.1; confirmed at 1.6.0). Call a writer.
- Expecting a second constructor call to be a no-op. Outside an
  already-used key it aborts `StateAlreadyConstructed`, whatever the
  constructor branches on (`context.constructor` changes nothing); a
  retrying workflow loops forever (reboot-crm-68, 1.6.0). A used key
  (`initialize`'s automatic per-(actor, method) key, or a repeated
  `.idempotently(alias)`) returns the memoized result without running
  the body. Get-or-create:

  ```python
  from rbt.v1alpha1.errors_pb2 import StateAlreadyConstructed

  try:
      logo, _ = await Logo.want(context, host)
  except Logo.WantAborted as aborted:
      if not isinstance(aborted.error, StateAlreadyConstructed):
          raise
      logo = Logo.ref(host)
  ```

- `except Seat.PlaceAborted: pass` to tolerate "already exists":
  `<Method>Aborted` also carries system errors: a ping timeout under
  load arrived as `PlaceAborted` and was swallowed, leaving actors
  missing (theater-network-15, 1.4.0). Check `aborted.error` and
  re-raise the rest, as above.
- Stamping caller identity in a constructor reached from another
  servicer: `context.auth` is `None` there; pass the owner as a
  request field (reboot-crm-03, 1.6.0; `servicer-authorizer.md` § Never).

## Limits

- Method names `read`, `write`, `delete`, `state`, `schedule`, `spawn`
  are rejected by codegen (they collide with the ref API); `User` also
  reserves `create` and `set_claims`; names may not start with `_`
  (1.6.0 source).
- `Type.ref()` with no ID is legal only inside a workflow (it means the
  workflow's own actor); elsewhere it raises `RuntimeError: \`ref()\`
  called without a \`state_id\` can only be used within a Workflow.`
- Every probe of a missing actor logs a `WARNING ... not constructed`
  line, silenced for 5 minutes per process (1.6.0 source), which can
  drown test output.
- Calls are awaited RPCs carrying no caller identity (above).
- In a workflow, writer and transaction calls need an idempotency
  choice (`servicer-workflow-calls.md`).
- A constructor is callable from `TransactionContext`, `WorkflowContext`
  and `ExternalContext` (including `InitializeContext`) only; not from a
  reader or writer (generated signature, 1.6.0).
- Constructors are not available through `Service.forall(ids)`, and
  cannot be scheduled (1.6.0 template).
- On a type with a factory, any non-constructor writer on a missing
  actor aborts with `StateNotConstructed { requires_constructor: true }`
  ("Does this actor exist?", above).

## Scales as

- A ref costs nothing; each call is one RPC through the runtime, and an
  existence probe is a full reader call. A constructor call costs the
  same as any mutating call; in dev, effect validation runs it twice.
  Costs are in `patterns-load-and-benchmarking.md`.

## Errors you will see

| Error text (stable prefix) | Meaning | Fix |
| --- | --- | --- |
| `aborted with 'StateNotConstructed'` | A reader (or, on a factory type, a writer) ran against an actor never constructed | Construct it first, or catch `<Method>Aborted` and check `isinstance(aborted.error, StateNotConstructed)` |
| `aborted with 'StateNotConstructed { requires_constructor: true }'` | A non-constructor writer on a type with a `factory=True` constructor | Call the constructor first |
| `AttributeError: 'XServicer' object has no attribute 'state_id'` | `self.state_id` on a servicer | `self.ref().state_id` / `context.state_id` |
| `MixedContextsError` / `has previously been used by a different \`Context\`` | One `WeakReference` reused across contexts | Fresh `Type.ref(id)` per context |
| `has illegal name: <Name> is reserved`, or only `protoc failed with exit status 1` | A method named `read`, `write`, `delete`, `state`, `schedule` or `spawn` | Rename it; `scripts/api_lint.py` finds it before generate |
| `InvalidStateRefError: The 'state_id' option must be at least 1 character(s) long` | Ref built from an empty stored ID, usually a new ID field never back-filled on an existing actor | Allocate the ID lazily on first use; treat `""` as empty in readers; see Never |
| `State '<id>' for state type '<type>' not constructed (call any writer to construct). Will silence this message for the next 5 minutes.` | A WARNING per probe of a missing actor | Expected when probing existence; construct singletons from `initialize` with a no-op writer |
| `TypeError: reboot.aio.contexts.WriterContext is not an instance or subclass of one of the expected type(s): ['reboot.aio.contexts.TransactionContext', 'reboot.aio.contexts.WorkflowContext', 'reboot.aio.external.ExternalContext']` | A writer called a writer or transaction (any actor) | Make the caller a `Transaction` |
| `AssertionError` (empty) | A dict or the wrong model passed where the request goes | Pass kwargs |
| `TypeError: Unexpected use of request type` | A request object passed in the context or options slot | `ref.method(context, field=value)` |
| `is a workflow and must be scheduled from a` | A workflow method awaited from a writer or transaction | `await ref.schedule().method(context, ...)` |
| `List item 0 has incompatible type "dict[str, Any]"` | mypy: dicts for a `list[Model]` kwarg | Build the API module's `Model` |
| `aborted with 'StateAlreadyConstructed'` | Explicit constructor called on an existing actor (e.g. `OpenAborted: aborted with 'StateAlreadyConstructed'`), also inside a transaction | Get-or-create pattern above (probe first), or construct via `.idempotently(...)` / `initialize`'s key |
| `AttributeError: 'WeakReference' object has no attribute` | A constructor called through `Service.ref(id)` | `Service.<ctor>(context, id, ...)` |
| `has no attribute "create"` | No factory named `create` (or none at all) | Call the declared factory, or a writer on a factory-less type |

## See also

- [`servicer-constructor.md`](servicer-constructor.md), writing the constructor body
- [`servicer-authorizer.md`](servicer-authorizer.md), nested calls carry no identity
- [`api-errors.md`](api-errors.md), inspecting `aborted.error`
