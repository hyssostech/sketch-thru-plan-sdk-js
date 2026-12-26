# 5.12.1 contract join: STP-1908 + STP-1823 naming P3 + STP-1821 D

## State
- Branch `claude/sdk-js-5.12.1`, from `main` 14585c4d0ded5f0e88d0d0ea5b1db82d3a6e9dcc. No PR, tag, version bump or publish.
- Joins, in order (each a `--no-ff` merge commit, `[skip ci]`):
  1. `claude/stp-1908-drop-both` @ 182fbd8 - clean.
  2. `claude/naming-p3-i4c-wording` @ 41249e1 - one conflict (below).
  3. `claude/filters-1821-d` @ 25d1dc0 - two conflicts (below).
  Then e32b5d8 STP-1803 wording, 3e0a503 `also_stored` removed + `STAMP@PLAN_ID`, 1a34555 STP-1808 wording.
- Contract: `info.version` 0.9.14 (naming branch), `contractVersion` 0.9.14, `x-surfaceSource` e59e87c (main's); not final; neither set here (O7).

## Resolutions
- `sketch-thru-plan-api.json`, PublishNaming description and two edge-case `when` texts: the naming branch's
  loaded-plan wording, with every "or both" / "for both" dropped as STP-1908 requires.
- `json-api/README.md`, activeScenario exemptions: the filters branch's list (adds PublishSharedView,
  DeleteSharedView), "plan or both publish" -> "plan publish".
- `test/contract.validations.vitest.ts`: the filters branch's test (wider exempt set, so a superset check),
  comment "plan or both" -> "plan". The test is renamed by that branch, not dropped.
- Generated, not hand-merged: `stpfiltertable.ts`, `stp-filter-conformance.json` (STP C# `StpFilterJsContractTests`)
  and `stp-view-answers.json` (recorded, STP `ViewBridgeTests`): byte-for-byte from `filters-1821-d`, only source.
- STP-1803 (e32b5d8): the 35 contract texts that 576d7c3..4aff702 change on release/5.12, applied leaf by leaf
  (each was unchanged on the join): "Limited in STP 5.12" on the 10 COA calls and 3 COA events, "batch" for
  "change set"; the three new view events' batchId text says "batch" too. SDK doc comments not ported.
- 3e0a503 (Q782, engine 8e8ec477c): `also_stored` gone from schema, GetNaming example, plan_id and
  also_stored_publishes texts, CHANGELOG. baseStamp describes the optional plan suffix `STAMP@PLAN_ID` (still a string).
- 1a34555: STP-1808's 6 leaves from 48673ae, as release/5.12 has them (each unchanged here before). STP-1473 not brought.

## Checks
- `npm ci` 0, `npm run build` 0, `node json-api/check-openrpc.js` 0 (also 0 on each source branch).
- At 1a34555: build 0, check-openrpc 0, vitest 535/535 (38 files).
- vitest, by test name (file + full name):
  | run | passed | failed | skipped | files |
  |---|---|---|---|---|
  | main | 313 | 0 | 0 | 34 |
  | stp-1908-drop-both | 317 | 0 | 0 | 35 |
  | naming-p3-i4c-wording | 313 | 0 | 0 | 34 |
  | filters-1821-d | 531 | 0 | 0 | 37 |
  | **join** | **535** | 0 | 0 | 38 |
- Every test green on a source branch is green on the join, except one name: "requires an active scenario for
  every call except the ones that create one and PublishNaming", which `filters-1821-d` renamed to
  "... PublishNaming and the Shared library writes" (same check, two more exemptions).

## Added over main
- Methods (7): GetPlanViews, AddPlanView, UpdatePlanView, DeletePlanView, ListSharedViews, PublishSharedView,
  DeleteSharedView.
- Events (4): PlanViewAdded, PlanViewModified, PlanViewDeleted, SharedViewChanged (SDK: `src/filters/`, `on...` handlers).
- Schemas (6): FilterFileEntry, PlanViewResult, SavedView, SavedViewInput, SharedViewList, SharedViewResult.
- NamingLayerStamp fields: stored, plan_id, publish_id, also_stored_publishes; NamingLayerEffect
  plans_unknown. PublishNaming target enum: global, plan (no "both").

## Open questions
1. `info.version` (O7): recommend 0.9.15 (7 methods + 4 events since 0.9.14, in step with this repo's 0.9.x
   additive bumps; 0.10.0 if the operator wants the views to mark a minor). Validations `contractVersion` must move with it.
2. `x-surfaceSource.commit` (O7): still e59e87c; recommend the STP 5.12.1 landing commit the surface is checked against.
3. Not fixed: CHANGELOG has no STP-1908 / STP-1821 D / STP-1803 / STP-1808 entries (operator's); `effects` still says "One entry
   per target layer"; `validate:schema` points at a missing `../validation/check-openrpc.js`.
