# Sketch-Thru-Plan Change Log
## Version 0.7.0 - STP 5.12.1 surface; a clear refusal from an older STP
- Works with STP 5.9.9 and later; the newest surface needs STP 5.12.1. Contract 0.9.15. The README has the table.
  0.6.17 was not published, so this version also carries its changes, the BREAKING one included
- Upgrade the plugins together with the SDK: plugins published before this version accept only SDK 0.6.x, so npm
  refuses them beside 0.7.0 (`ERESOLVE`). The first versions that accept 0.7.0 are arcgis 0.1.5, googlemaps 0.1.3,
  leaflet 0.1.2, jmsrenderer 0.1.1, awsspeech 0.1.3, azurespeech 0.3.6 and voskspeech 0.1.2. They still accept
  0.6.15 and later 0.6 versions (STP-2103)
- Unit naming (STP 5.12.1, STP-2103), matching `HyssosTech.Sdk.STP` 0.7.0: `getNaming`, `publishNaming`,
  `onNamingChanged` and the naming types (`NamingNotice`, `NamingTarget`, `NamingPublishResult` and their parts). A
  publish answered `stale_base` or `refused` returns its result; any other refusal rejects
- Saved views (STP 5.12.1, STP-1821): `getPlanViews`, `addPlanView`, `updatePlanView`, `deletePlanView`,
  `listSharedViews`, `publishSharedView`, `deleteSharedView`, and the plan and shared view events
- Filters (STP-1821): `StpFilter`, `StpFilterPart`, `StpSavedFilter`, `StpFilterFile` and `StpStoredView` read, check
  and write STP's filters in the client. `HyssosTech.Sdk.STP` 0.7.0 has the same classes, and a filter file written by
  one SDK reads the same in the other (STP-2103)
- Phases of the plan (STP 5.12.1, STP-2100), matching `HyssosTech.Sdk.STP` 0.7.0: `getPhases`, `addPhase`, `updatePhase`,
  `deletePhase`, `onPhaseAdded`, `onPhaseModified`, `onPhaseDeleted`, and `StpPhase`, `StpPhaseInput`,
  `StpPhaseOutcome`, `StpPhaseStatus` and `STP_PHASE_COLORS`. `baseVersion` is the phase's `dbVersion`. The Scenario sample
  has a phases panel
- A saved view can hold the phases that are on: `StpFilterPart` reads and writes kind `phases` (`pickedPhases`), in an
  entry of version 5. An SDK or an STP without phases skips such a view and reads the rest of the file
- Calling an older STP (STP-2103): a method the connected STP does not serve now rejects with
  `StpMethodNotServedError`, which names the method and the first STP release that serves it. Other refusals are a
  `StpRefusalError`, with STP's text unchanged. Both extend `Error`, so existing handlers still work
- A request STP never answers now says which method: "Operation timed out: STP did not answer GetNaming. ..." The
  message still starts with "Operation timed out", but code that compared the whole text must change
- `stpReleaseServing(name)` gives the first STP release that serves a method or event, from the new
  `json-api/sketch-thru-plan-releases.json`. It is `undefined` where no public release note says
- A lost connection is retried until it is back (STP-2120): at once, then after 1, 2, 5, 10, 20 and 40 seconds, then
  every 60 seconds, registering again each time. Only `disconnect()` stops it. Before, one attempt was made
- What an application sees on a loss has changed, so code that matches the old texts must change. `onError`
  (`onStpMessage`, level Error) gets "Lost connection to STP. Retrying until it is back; check that the service is
  running", once per loss, and only if the attempt made at once fails. "... refresh page to retry" is gone, both as
  "Lost connection to STP. ..." and as "Error connecting to STP. ...". Nothing is reported when the connection is back
- A client that named no session no longer sends the one STP gave it: after a reconnect, `refreshSubscriptions` or a
  repeated `connect`, it follows STP's default session in force then. A named session is sent as named. A session is
  named by passing it to `connect` or assigning the connector's `sessionId`, which reads as what STP answered;
  assigning `undefined` or `''` drops the name
- `disconnect()` also cancels a `connect()` that is still opening its socket, which then rejects
- OpenRPC contract (STP-1823, Q782): `NamingLayerStamp.also_stored`, the stamp list, is gone; the
  engine sends `publish_id` and `also_stored_publishes` instead. A plan `PublishNaming` `baseStamp`
  may carry the plan as `STAMP@PLAN_ID`: the engine then refuses a publish into any other plan.
- OpenRPC contract 0.9.15 (STP-2100): methods `GetPhases`, `AddPhase`, `UpdatePhase` and `DeletePhase`, events
  `PhaseAdded`, `PhaseModified` and `PhaseDeleted`, schemas `Phase`, `PhaseInput` and `PhaseResult`. A phase's `color` is
  open text; `x-stpKnownValues` lists the names known now. Call-validation rules 1.0.13 cover the three writes
- OpenRPC contract 0.9.14 (STP-1823): `NamingLayerEffect` gains `plans_unknown` (global target:
  the engine could not tell a plan's identity, so it gives no `sessions_reached` count). A refused
  `PublishNaming` notice's plan-layer `plan_id` names the plan loaded now; a client ends its plan
  edit only on a non-empty id that differs from its own. Naming descriptions talk about the loaded
  plan, not the session (naming has two scopes, global and plan).
- OpenRPC contract 0.9.13 (STP-1823): the PublishNaming refusal texts match the engine's reworded
  ones (a loaded plan, not a session), `sessions_reached` counts distinct loaded plans (wire name
  kept), and a GetNaming example carries `stored` and `plan_id`.
- OpenRPC contract: `NamingLayerStamp` gains two optional plan-layer fields, `publish_id` and
  `also_stored_publishes` (STP-1823). An engine names each plan publish, so a client waiting for
  the store matches its own publish by id, not by stamp, which another publish of the same names
  shares. Both are absent from an older engine's notices; a client then matches by stamp as before
- OpenRPC contract: `NamingLayerStamp` documents the plan-layer acknowledgement fields the engine
  sends, `stored` and `plan_id` (STP-1823), both optional. The `layer`
  description names the two naming scopes, global and plan.
- Samples for STP 5.12: task history, batches, object sets and symbol search, and the C2SIM
  `refuseUnconfirmedPlaceholders` option. `samples/PARITY.md` lists every contract method and event with the JS and
  .NET SDK members that carry it and the samples that show it (`node scripts/sample-parity.mjs`)
- Naming: what earlier entries call "change sets" (STP-1265, `onBatchStarted` / `onBatchEnded` and the `batchId`
  argument) is now called "batches" in the docs, the JSDoc and the samples; the sample is `samples/batches`. The
  contract's descriptions say "batch" too (text only). No API or wire name changed. The
  engine's "change set" (the MilTable symbol-set selection) is a different thing
- COA calls exist for creating COAs and their task orgs, but in 5.12 symbols and tasks are not assigned to a COA, so planning by COA is not supported. The COA calls and handlers (`addCoa`, `updateCoa`, `deleteCoa`,
  `setCurrentCoa`, `getCoaContent`, `importCoaContent`, `getCoaObjectSet`, `importCoaFromObjectSet`,
  `setCoaTaskOrg`, `resetCoaTaskOrg`, `onCoaAdded`, `onCoaModified`, `onCoaDeleted`, `onCoaSwitched`) stay, and
  their docs and contract descriptions say so; there is no COA sample
- Contract descriptions (text only, STP-1808): `AddSymbol` is for a sidc from the user's data,
  a file or STP, passed as given, and says that a 2525C-only sidc is converted to 2525D;
  `SendSimulatedSpeechRecognition` is the path for a symbol or task described in words; `SearchSymbol` names the
  bridge's `/symbol-index.json` route, says its codes are a symbol type's template (default affiliation, echelon
  00), and its refusal reads `symbol index not available: <source> (<reason>)`, a path or a URL
- OpenRPC contract 0.9.15 (STP-1473): the 16 component schemas that had properties but no type (`LatLon`, `Location`,
  `StpSymbol`, `StpTask`, `StpTaskOrg` and others) now say `"type": "object"`. Without it a JSON Schema validator
  accepted a string where one of these goes, and the engine dropped it. A validator built on this contract now refuses
  that string before it is sent. Whether any engine version applied such a string has not been checked on a live engine
- `onPenDown` is deprecated: it never fires, because STP sends no PenDown event. It is kept so that code that
  assigns it still compiles
## Version 0.6.17 - BREAKING: task enum values now match the wire
- BREAKING: `TaskWhat`, `TaskHow`, `TaskWhy` and `TaskROE` values are now the engine's
  member names, which is what the engine sends: `"ambush"` -> `"AMBUSH"`,
  `"cordon_and_search"` -> `"CORDON_AND_SEARCH"`, `"hold"` -> `"Hold"`. The old
  lower-case values never matched a live task, so `task.what === TaskWhat.Ambush` was
  always false; it now works. Update any comparison keyed on the old strings
- Fixed rules of engagement never arriving: the engine sends and reads it as `roe`,
  and `StpTask` declared `rulesOfEngagement`. `StpTask.roe` added;
  `rulesOfEngagement` is a deprecated alias of it, and a task sent with `addTask` or
  `updateTask` now carries `roe` where the engine reads it
- Fixed C2SIM rules of engagement never applying: `StpC2SIMOptions.rulesOfEngagement`
  took `'ROEHold'`, `'ROEFree'` and `'ROETight'`, which the engine ignored, keeping its
  configured default. It now takes the engine's `'Hold'`, `'Free'` and `'Tight'`; the old
  spellings are deprecated and sent as the engine value (STP-694)
- Added `StpC2SIMOptions.validationSchema` and `includeDescriptionInName`, two keys the
  engine accepted that the SDK could not set
- OpenRPC contract raised to 0.5.0: the C2SIM `options` keys of `GetC2SIMContent`,
  `PullC2SIMInitialization` and `PushC2SIMContent` are spelled as `StpC2SIMOptions` sends
  them (`resturl` -> `restUrl`, `fullto` -> `fullTO`, ...), so a strict schema validator
  accepts what the SDK sends; the engine accepts any casing (STP-694)
- Fixed `disconnect()` leaving a live connection open: it closed the socket only when
  the socket was not open (STP-1070). It now closes an open or connecting socket, does
  not reconnect afterwards, and does nothing when the socket is already closing or closed
- `@deprecated` tags now reach the published type definitions; the build had been
  stripping every doc comment from them
- Added `TaskWhat.HarassmentFires` (`HARASSMENT_FIRES`), the corrected spelling the
  engine uses since STP-1019; `TaskWhat.HarrassmentFires` is deprecated
- Added the 11 `TaskWhat` members the engine had that this SDK lacked: `Canalize`,
  `Contain`, `Control`, `Counterreconnaissance`, `Disengage`, `Exfiltrate`, `Interdict`,
  `Isolate`, `Reduce`, `Suppress`, and `Demonstrating` (deprecated)
- Deprecated the task values the engine no longer produces: `TaskWhat.Looting`,
  `Rioting`, `SeekRefuge`, `Demonstrating` and `TaskHow.Civilian` (STP-1001),
  `TaskHow.Insurgent` and `NgoOperation` (STP-1019). They stay until the next major
  release so older servers and saved data still compare
- OpenRPC contract: `TaskROE` values and the task enum descriptions corrected to the
  wire spelling
- Fixed `resetCoaTaskOrg` sending `SetCoaTaskOrg`, with the COA poid as `affiliation`
  and the timeout as `coaPoid`; it now sends `ResetCoaTaskOrg`. It also accepts
  `{ affiliation, coaPoid }`, so `resetCoaTaskOrg({ affiliation: 'friend' })` resets the
  default task org for an affiliation; a plain string is still taken as the COA poid
- Documented the COA methods as the engine now dispatches them (STP-1058), and
  `importCoaContent`, `importTaskOrgContent` and their object-set forms keep the poids
  in the content rather than generating new ones
- OpenRPC contract raised to 0.6.0: the eight COA methods (`AddCoa`, `UpdateCoa`,
  `DeleteCoa`, `SetCurrentCoa`, `GetCoaContent`, `ImportCoaContent`, `SetCoaTaskOrg`,
  `ResetCoaTaskOrg`) lose `x-engineDispatch: none` and are described as dispatched;
  `ResetCoaTaskOrg` gains `affiliation`; `CoaAdded`, `CoaModified` and `CoaDeleted` added
  to `x-stpEvents`; the "fresh unique IDs" claim on the four import methods corrected
- OpenRPC contract raised to 0.6.1: per-COA task orgs described. `coaPoid` on
  `SetCoaTaskOrg` ties a TO to one COA; on `ResetCoaTaskOrg` it clears that tie, for one
  affiliation or all of them. Engines before STP-1077 refuse a `coaPoid`
- OpenRPC contract raised to 0.7.0 (STP-1059): every method carries `x-stpSafety`
  (`read` / `write` / `destructive`); the 35 fire-and-forget methods carry
  `x-stpInform`; the two calls that reach the C2SIM server carry `x-stpOpenWorld`.
  Descriptions corrected from the engine source: the imports and `SyncScenarioSession`
  REPLACE resident objects with the same poid and keep the rest (sync does not discard
  the current scenario); `PushC2SIMContent` sends to the external C2SIM server and
  imports nothing; `PullC2SIMInitialization` returns the content without loading it
- OpenRPC contract raised to 0.8.0 (STP-1059): every method carries `x-stpEmits`, the
  events that follow a call - each with `when` (`always` / `if` / `may`), a `condition`
  and `to` (`caller` / `session`); reads emit nothing except the `JoinScenarioSession`
  replay. Methods the engine does not yet serve as described carry `x-stpKnownIssues`
  (STP-1077 per-COA task orgs, STP-1078 COA events, STP-1079 COA and role switch waits,
  STP-1080 undo, discarded ink, task confirm/update and TO relationship events).
  Descriptions corrected: `NewScenario` goes to the other clients of the session, never
  the caller; `JoinScenarioSession` replays no `TaskOrgAdded`; `SetSpeechListening`
  reports no event; `SpeechRecognized` carries the single phrase that integrated; imports
  report a replaced object as `*Added`, not `*Modified`
- OpenRPC contract raised to 0.9.0 (STP-1059). Every method now carries an `examples`
  pairing captured from a live engine, with the events it produced (`x-stpEventsObserved`),
  and `x-stpEdgeCases`: what the engine did with bad or unusual input (`refused`,
  `announced`, `ignored` or `accepted`), 197 cases across the methods.
  - `CreateNewScenario` returns the new scenario's poid, not null (STP-1087).
  - `x-stpKnownIssues` changes:
    - STP-1078 and STP-1079 are fixed, so they are no longer listed;
    - added STP-1088 (task-org unit and relationship parameter names);
    - added STP-1089 (relationship events);
    - added STP-1090 (the object-set round trip);
    - added STP-1091 (writes that do not validate their target).
- OpenRPC contract raised to 0.9.1 (STP-1059): every method description is rewritten for a
  model reader. Each says when to use the method rather than its neighbours, what must exist
  first, what the call changes and what comes back. Fire-and-forget methods say that only
  events answer. Corrected from the engine source and the live capture:
  - `ResetStpScenario` discards the scenario too;
  - `PullC2SIMInitialization` returns only the XML;
  - `SetRole` ignores `createIfNone` and sets the client's own role;
  - `ConfirmTask` always confirms;
  - `ResetSegmentationTimeout` leaves the wait timeout;
  - `ResetRole` leaves no role;
  - `ResetDefaultTaskOrg` resets the friend default for any value but `hostile`;
  - the object-set and `GetAllObjects` JSON carries content only in the engine term.
  - STP-1088 is fixed in the engine (STP#348), so it is no longer listed. Engines before it drop
    `toUnit` / `toRelationship`, and the descriptions say so.
- Added `json-api/sketch-thru-plan-validations.json` and its schema (STP-1064): the shared rule set
  a client evaluates around every state-changing call - preconditions, required params and poid
  references before it, and the events that prove it was done after it. See the JSON API README,
  "Call validations"
- OpenRPC contract raised to 0.9.2 (STP-943): STP-1089, STP-1080 and STP-1083 are fixed in the
  engine, so they are no longer listed in `x-stpKnownIssues`; each description keeps one sentence
  on what an engine before the fix does. Re-captured from a live engine:
  - `AddTaskOrgRelationship`, `UpdateTaskOrgRelationship` and `DeleteTaskOrgRelationship` send
    `TaskOrgRelationshipAdded` / `Modified` / `Deleted`, one each, to every client in the session.
    An `AddTaskOrgRelationship` whose parent and child are unknown is stored and announced too;
  - `UndoLastOp` replays the undone operation as `*Added` / `*Modified` / `*Deleted` with
    `isUndo: true`, to every client in the session, for symbols, tasks, task org units and
    relationships. Undoing a task add takes two calls (the add is followed by a change);
  - `UpdateTask` sends `TaskModified`. Alternates carrying an out-of-date `dbVersion` (taken from an
    earlier event) are dropped silently - a new edge case;
  - `ConfirmTask` honours `isConfirmed`: `false` sets `uiStatus` back to `confirming`; omitted, it
    confirms;
  - a sketch that is not recognized (`SendInk`, `RecognizeNow`) still sends `InkProcessed`, about
    10 s later;
  - `JoinScenarioSession` and `GetScenarioContent` work after an undone add (STP-1083);
  - `SendInk` without `strokePoints`, or with a malformed time, is announced with an `StpMessage`
    (since STP-1088), no longer ignored.
- Call-validation rules 1.0.1, checked against contract 0.9.2: the relationship methods and
  `UpdateTask` expect their events again; no rule marks events unverifiable
- `confirmTask`, `updateTask`, `undoLastOp` and the task org relationship methods say in their
  doc comments what an engine before STP-1080 / STP-1089 does
- OpenRPC contract raised to 0.9.3 (STP-943): STP-1090 is fixed in the engine, so the eight
  object-set methods no longer list it in `x-stpKnownIssues`; each description keeps one sentence
  on what an engine before the fix does. Re-captured from a live engine:
  - `GetCoaObjectSet`, `GetTaskOrgObjectSet` and `GetScenarioObjectSet` carry each object's
    `PrologTerm` as a string, the object's STP text (the text `Get*Content` returns), and their
    output is valid input for the matching `*FromObjectSet` import as it is;
  - the five imports (`ImportCoaFromObjectSet`, `ImportTaskOrgFromObjectSet`,
    `ImportPlanDataFromObjectSet`, `LoadNewScenarioFromObjectSet`,
    `SyncScenarioSessionFromObjectSet`) read that text back. Refused before anything is applied,
    with the object named: an object without `PrologTerm` (a deletion marker aside), the old array
    form, text that is not an object, an entry that is not an object. A load the engine stops part
    way answers `success: false` naming the object that stopped it, what was applied before it and
    what was not - new edge cases for each, with the captured messages;
  - the loads are not all-or-nothing: objects applied before the one that stopped a load stay
    applied and announced. `ImportPlanDataFromObjectSet` of a `GetScenarioObjectSet` output adds a
    second `planning_scenario`, as `ImportPlanData` does with the text;
  - `GetAllObjects`, `GetTaskOrgObjects` and `GetScenarioContent` no longer call the JSON forms
    large. `PrologTerm` stays out of the examples (STP-1085); the examples say so.
- Call-validation rules 1.0.2, checked against contract 0.9.3; no rule changed
- The object-set methods say in their doc comments that `get*ObjectSet` output round-trips into
  the matching import, what is refused, that a load is not all-or-nothing, and what an engine
  before STP-1090 does
- OpenRPC contract raised to 0.9.4 (STP-943): STP-1091 is fixed in the engine, so `UpdateTask`,
  `UpdateTaskOrg`, `AddTask`, `AddTaskOrgUnit`, `SetDefaultTaskOrg`, `ResetDefaultTaskOrg`,
  `SetCoaTaskOrg` and `SetRole` no longer list it in `x-stpKnownIssues`. Each description keeps
  one sentence on what an engine before the fix does. Edge cases re-captured from a live engine:
  - `UpdateSymbol`, `UpdateTask`, `UpdateTaskOrg`, `UpdateTaskOrgUnit`,
    `UpdateTaskOrgRelationship` and `UpdateCoa` refuse a missing or unknown poid, or one that
    names a deleted object or an object of another type. The refusal is an `StpMessage`, or
    `success: false` through `Request`, and nothing changes. Before the fix the engine ignored an
    unknown poid, `UpdateTask` stored a new task under it, and a cross-type update rewrote the
    object's type. The `*Deleted` "instead" events and `UpdateTask`'s `TaskAdded` are no longer
    listed in `x-stpEmits`; `StpMessage` is listed on these methods for the refusal;
  - `AddTask` with a `who`, and `AddTaskOrgUnit` with a `parentTO`, that names no live object is
    refused, with no orphan created;
  - `SetDefaultTaskOrg` and `SetCoaTaskOrg` refuse a missing or unknown TO poid, or one that is
    not a TO; `SetRole` refuses an unknown role; `ResetDefaultTaskOrg` and `ResetCoaTaskOrg`
    take only `friend`, `hostile` or `any`, so a missing `affiliation` no longer clears the
    friend default;
  - `SetCurrentCoa` refuses an unknown poid at once, not after 10 s;
  - `ResetDefaultTaskOrg` and `SetDefaultTaskOrg` answer a client that has a current COA; before
    the fix they timed out. Writes with no active scenario are still accepted (the
    `no active scenario` cases).
- Call-validation rules 1.0.3, checked against contract 0.9.4; no rule changed. The engine now
  enforces the `references` of the methods above itself
- OpenRPC contract raised to 0.9.5 (STP-943):
  - STP-1077 is fixed in the engine: per-COA task orgs. `SetCoaTaskOrg` / `ResetCoaTaskOrg` with
    `coaPoid` bind / clear a task org for one COA instead of being refused. The binding is stored on
    the COA - the new `StpCoa` fields `friendTaskOrg` / `hostileTaskOrg` - so it is saved with the
    scenario; `CoaModified` goes to every client and `TaskOrgSwitched` to each client whose current
    COA it is. Deleting a bound task org clears the binding (`CoaModified` on `DeleteTaskOrg`). The
    two methods no longer list STP-1077 in `x-stpKnownIssues`; edge cases re-captured live.
  - STP-1095: the five `*FromObjectSet` imports refuse a missing `objects` naming the parameter,
    and `ImportPlanDataFromObjectSet` / `ImportPlanData` leave the content's `planning_scenario` out
    (a second one used to be added). Each description says what an engine before the fix does.
- `StpCoa` gains `friendTaskOrg` and `hostileTaskOrg`
- Call-validation rules 1.0.4, checked against contract 0.9.5; no rule changed
- Task history (STP-1261, with the WebSockets bridge in STP-1260): new `onTaskEventAdded(poid, entry, batchId)` and
  `onTaskEventModified(poid, entry, batchId)` handlers - every entry of a task's history (an edit, a retask, a confirm,
  a delete, an undo, by any client through any path, or a comment), and a comment's edit or delete (a deleted comment
  arrives as its tombstone). New `getTaskHistory(taskPoid)` (newest first, each entry with its poid),
  `addTaskComment(taskPoid, text)` (returns the entry poid), `editTaskComment(entryPoid, text)` and
  `deleteTaskComment(entryPoid)`; only a comment's author may change it. New types `StpTaskHistoryEntry` and
  `StpTaskHistoryItem`. Set `StpWebSocketsConnector.user` (a display name) before `connect` so the history names the
  person; a client that registers without one cannot add comments
- OpenRPC contract raised to 0.9.9 (STP-1261): methods `GetTaskHistory`, `AddTaskComment`, `EditTaskComment` and
  `DeleteTaskComment`, events `TaskEventAdded` and `TaskEventModified`, schema `TaskHistoryEntry` (engine fsTYPE
  task_event; not `StpTaskEvent`, which is the wire shape of a task), and an optional `user` param on `Register`
- Call-validation rules 1.0.8, checked against contract 0.9.9: rules for the three comment methods
- OpenRPC contract raised to 0.9.10 (STP-1373): method `SearchSymbol` (find symbols by typed text, best first)
  and schema `SymbolSearchResult`. It carries the new `"x-layer": "client"`: the SDK answers it from a symbol
  index it loads, and the engine never receives it. New `json-api/sketch-thru-plan-symbol-index.schema.json`
  (the index format, `stp.symbol-index.v1`) and `json-api/symbol-search/` (an invented index and the cases
  every SDK's ranker must answer). The real index ships with STP, not here
- `SearchSymbol` ranking stated as STP's own symbol search (STP-1373): passes in order, then a tf-idf relevance
  score over the phrases (the classic Lucene similarity STP uses), equal scores by key - no longer coverage-then-length.
  The conformance cases gain `expectSet` (these keys, any order) where the order is a scoring detail: a prefix, a typo
  and a shared stem
- `SearchSymbol`: an entry whose phrase is exactly the text ranks first (STP-1373, operator's ruling 2026-10-26: the
  hybrid ranker). STP's own search can put a longer entry first when its phrasings repeat the words; the SDKs
  answer the exact phrase. New fixture entries Q600 / Q610 and the case that holds it
- `SymbolSearch` (STP-1373): this SDK answers `SearchSymbol` itself. `SymbolSearch.fromIndex(json)` takes an index the
  app supplies and `SymbolSearch.load(url)` fetches one; `search(text, maxResults = 20)` returns `SymbolSearchResult[]`
  best first. The ranking is the .NET SDK's, number for number. A missing or unreadable index throws
  `SymbolIndexUnavailableError` with the contract's message, never an empty answer. The contract's conformance cases
  run as tests
- `SymbolSearch.load()` with no URL (STP-1383): loads the index STP serves at `/symbol-index.json` on its WebSocket
  bridge port (STP 5.11.2 and later). It uses the most recently connected `StpWebSocketsConnector`'s host and port,
  and with none connected refuses with `SymbolIndexUnavailableError` ("connect first or pass a URL") - there is no
  localhost default; an explicit URL still wins. New `StpWebSocketsConnector.symbolIndexUrl`,
  `symbolIndexUrlFor(connstring)` and `SYMBOL_INDEX_PATH`. An STP that does not serve the
  route, or has no index installed, is a `SymbolIndexUnavailableError` that says so, never an empty answer
- Call-validation rules 1.0.9, checked against contract 0.9.10; no rule changed (`SearchSymbol` is a read)
- OpenRPC contract raised to 0.9.11 (STP-1159): the engineer role is `ENGINEER`; `ENG` stays in
  `StpRole` as an alias. The engine names the role `engineer`, and from STP-1159 it sends `eng` as
  `engineer`, so `RoleSwitched` reports `engineer` for either. Engines before STP-1159 confirm `eng`,
  but their task recognizer does not know it and keeps the client's previous role. The SetRole
  refusals name `engineer`; `creatorRole` descriptions list the lower-case names the engine sends
- Added `StpRole.engineer` (`'ENGINEER'`); `StpRole.eng` is deprecated
- Call-validation rules 1.0.10, checked against contract 0.9.11; no rule changed
- OpenRPC contract raised to 0.9.12 (STP-1706 P2): methods `GetNaming` (the session's effective naming
  convention) and `PublishNaming` (publish a global, plan or both customization layer, with a base stamp and
  check-only), event `NamingChanged`, and the schemas they carry in the engine's own snake_case JSON
  (`NamingNotice`, `NamingCustomization`, `NamingPublishResult` and their parts). `PublishNaming` is
  `destructive`: it replaces the target layer whole, for every session on a global publish
- `PublishNaming` documents the engine's no-scenario refusal (operator ruling 283(a)): a plan or both publish in a
  session with no active scenario is refused (status `refused`, nothing stored, `checkOnly` included), as is a plan
  publish from a connection with no session; a global publish needs no scenario
- Call-validation rules 1.0.12, checked against contract 0.9.12: a rule for `PublishNaming`, with no
  `activeScenario` precondition (the engine refuses a plan publish without one; a global publish needs none)
- Change sets (STP-1265): new `onBatchStarted(batch)` and `onBatchEnded(batch)` handlers. The engine now groups a
  bulk operation's object events - a load, an import, a reconcile, a Confirm all, a multi-delete, a join's replay - into
  a change set, and every object handler (`onSymbolAdded` ... `onCoaDeleted`) receives the change set's id as a new
  optional trailing `batchId` argument, `undefined` outside one. Existing handlers are unaffected. A client can tell a
  bulk arrival from a lone add without timing; do not wait for `onBatchStarted`, an older engine sends none.
  New types `StpBatchStarted` and `StpBatchEnded`
- OpenRPC contract raised to 0.9.8 (STP-1265): events `BatchStarted` and `BatchEnded`, and a trailing nullable
  `batchId` param on the 18 object events
- Call-validation rules 1.0.7, checked against contract 0.9.8; no rule changed
- OpenRPC contract raised to 0.9.7 (STP-973): new C2SIM option `refuseUnconfirmedPlaceholders` (boolean, default
  false) on `GetC2SIMContent`, `PullC2SIMInitialization` and `PushC2SIMContent`, and on `StpC2SIMOptions`. The engine
  now reads the placement grade COARenderer stamps on each graphic and warns, per task, about every estimate staff have
  not confirmed; with this option a rung-5 placeholder refuses the document instead. It has an effect only where the
  engine builds the document (`GetC2SIMContent`); a pull or a push of a ready document accepts and ignores it
- Call-validation rules 1.0.6, checked against contract 0.9.7; no rule changed
- OpenRPC contract raised to 0.9.6 (STP-943): STP-1095 - a `*FromObjectSet` load cut off by the
  request timeout answers `success: false` with a report like that of a load that stops: the objects
  applied, any skipped, the object in flight (sent with no reply yet; the engine may still apply it) and
  those not sent. The report is also announced as `StpMessage`, which is all a client whose own timeout
  fired first receives. Before, the answer was "The operation was canceled.", naming nothing. New edge
  case on `ImportPlanDataFromObjectSet`, captured live
- Call-validation rules 1.0.5, checked against contract 0.9.6; no rule changed

## Version 0.6.16
- Fixed `connect()` opening a second WebSocket when called on an already-connected
  instance; a redundant `connect()` now updates the registration in place
- Hardened the release path: publish credentials and third-party install code no
  longer share a job, GitHub Actions are SHA-pinned and enforced, the plugin pack
  surface and release manifest are gated, and a package whose content changed
  without a version bump now fails the build
- CDN subresources in the samples are pinned to exact versions and carry SRI,
  including those loaded dynamically from JavaScript rather than script tags
- SonarQube analysis configured, its coverage import fixed, and the XSS sinks in
  the samples closed
- Documentation corrected for the workspace build - bundles are generated rather
  than committed - and the generated API index links fixed

## Version 0.6.15
- Added 17 methods matching dispatch arms the engine already exposed:
  `advertiseViewport`, `changeTimeOut`, `getActiveScenarioDescription`,
  `getAllObjects`, `getDeletedObjects`, `getPoidObject`, `getScenarioTaskOrgList`,
  `getTaskOrgObjects`, `recognizeNow`, `resetRole`, `resetSegmentationTimeout`,
  `resetStpScenario`, `sendAudioCaptureState`, `sendListen`, `setAutoTasking`,
  `setSpeechListening`, `undoLastOp`
- Added handling for three events the engine emits but the SDK could never
  receive: `onNewScenario`, `onSpeechDiscarded`, `onSpeechParsed`
- Restored `onCoaSwitched`, whose dispatch arm was commented out
- Added `refreshSubscriptions()`, so handlers attached after `connect()` are routed
- OpenRPC contract raised to 0.4.0: the added methods documented, transport-level
  messages marked `x-layer`, and the C2SIM `options` keys enumerated

## Version 0.6.14 - BREAKING: symbology enum values renamed on the wire
- BREAKING: `assumedfriend` -> `assumed_friend`, `suspected` -> `suspect`,
  `armygroup` -> `army_group`, `dummy*` -> `feint_dummy*`. Update any comparison
  keyed on the old strings
- The SDK source and its tests now live in this repository as the canonical
  `sketch-thru-plan-sdk`; they were previously maintained separately
- Fixed the `modifier` union declaring `'task_force '` with a trailing space, so
  `modifier === 'task_force'` could never match

## Version 0.6.13-alpha.0
- Added `sendSimulatedSpeechRecognition()` method to send typed text as simulated speech recognition
- Added `extensions` property to `StpItem`, `StpTaskOrg`, and `StpTaskOrgRelationship` for roundtripping custom client data through STP

## Version 0.6.12
- Updated package versions

## Version 0.6.11
- Added C2SIM task property: rulesOfEngagement
- Added parameter to toggle task confirmation from/to un/confirmed
- Added Task Org Unit property that contains the speech phrases generated from the `name`

## Version 0.6.10
- Added C2SIM configuration parameters: includeMapGraphicId, entityNameCharLimit, rulesOfEngagement

## Version 0.6.9 
- Added C2SIM properties to symbols: DIS code, federate, resources

## Version 0.6.8 
- Fixed issue that caused C2SIM Export operation errors messages not to be received
- Added `importPlanData()` method that loads additional data into an existing scenario

## Version 0.6.7 - Wed Nov 22, 2023
- Added C2SIM generation options to proxy ctor

## Version 0.6.6 - Fri Nov 17, 2023
- Added C2SIM report event propagation
- Moved C2SIM methods to proxy object (prep for adding options)

## Version 0.6.5 - Wed Nov 15, 2023
- Added C2SIM interaction support

## Version 0.6.4 - Wed Aug 1, 2023
- Added `syncScenarioSession()` method that reconciles app content with a session context 
- Returning session id on `connect()`

## Version 0.6.3 - Wed Jul 19, 2023
- Added optional sessionId parameter to `connect()`

## Version 0.6.2 - Fri Jun 16, 2023
- Added custom command events
- Removed redundant `poids` parameter from `onSymbolEdited event (is the same as `location.candidatePoids`)

## Version 0.6.1 - Wed May 31, 2023
- Added support for TO import/export
- Fixed typedoc definitions

## Version 0.6.0 - Tue May 17, 2023
- Added support for role switching

## Version 0.6.0 - Tue May 16, 2023
- Added support for scenario management

## Version 0.5.1 - Thu May 4 2023
- Added support for Task Orgs - Units and Relationships
- For symbols created from a Task Org/ORBAT, the unique id of the Task Org Unit that this symbol was created from is included as a `toUnitPoid` property


## Version 0.5.0 - Tue May 2 2023
- Added support for Tasks
- Updated package versions to remove vulnerabilities

## Version 0.4.0 - Wed Feb 17 2021
- Removed the speech code from the SDK - needs to be added via the separate [`@hyssostech/azurespeech-plugin`](https://github.com/hyssostech/sketch-thru-plan-sdk-resources/tree/main/plugins/speech) or other compatible plugin

## Version 0.3.1 - Tue Jan 26 2021
- Restricting the speech display to client that produced it
- Added `asGeoJSON()` method to stpsymbol
- Removed deprecated code that 

## Version 0.3.0 - Thu Jan 21 2021
- Added support for symbol update, deletion, n-best selection
- Strict mode compliance changes

## Version 0.2.0 - Thu Jan 21 2021
- Switched from gulp to simpler npm scripts
- Moved to rollup from browserify, added prettier
- Some refactoring and cleanup of the connector code

## Version 0.1.5 - Mon Nov 2 2020
- Improvements to documentation

## Version 0.1.4 - Mon Nov 2 2020
- Improvements to documentation

## Version 0.1.3 - Mon Nov 2 2020

- package.json cleanup
- Connector code cleanup 

## Version 0.1.2 - Thu Oct 29 2020
- Added typedoc documentation
- Hosting docs in github pages

## Version 0.1.1 - Wed Oct 28 2020
- Refactored to isolate the speech recognition bits, which can be replaced by other services
- Moved samples and quickstart to a separate resources project

## Version 0.1.0 - Tue Oct 27 2020
- Minimal support for sketch and speech collection, symbol recognition handling