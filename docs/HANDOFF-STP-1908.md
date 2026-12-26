# STP-1908 handoff: the contract no longer offers the naming target "both"

## State
- Branch: `claude/stp-1908-drop-both`
- Head of the reviewed change: `b1930446a956ea97fe9ddec51d47d7bb739f3a20` (this file is one commit on top)
- Base: `main` at `14585c4d0ded5f0e88d0d0ea5b1db82d3a6e9dcc`
- Review: passed, no FIX items (reported by the supervisor)
- No PR, version bump, CHANGELOG entry, tag or publish.

## What changed
- `json-api/sketch-thru-plan-api.json`, `PublishNaming` only: "both" removed from the `target` enum and
  the descriptions; the "target both" edge case deleted; the unknown-target message now reads
  `TARGET 'x' is not one of global, plan`.
- `json-api/README.md` and one comment in `test/contract.validations.vitest.ts`: "plan or both" -> "plan".
- New `test/contract.naming-target.vitest.ts`; expected values from the engine's
  `NamingPublishTarget.Parse` (STP-1854).

## Checks
- New test: 4/4 red on the base contract, green on head.
- `npm test`: base 313 passed (34 files), head 317 passed (35 files).
- `npm run build`: exit 0 on base and head.
- `node json-api/check-openrpc.js`: exit 0, same output on base and head.
- Nothing generated: the SDK source has no `PublishNaming` method or naming types.
- Engine behaviour was read from STP source, not run.

## Landing
The operator merges this branch to sdk-js `main` with the SDK release that goes with 5.12.0.
Version and CHANGELOG are the operator's. CHANGELOG history lines that say "plan or both" stay.

## Downstream (not done)
`stp-mcp` pins the contract at `48673ae`, which has no `PublishNaming` (per the supervisor),
so its next `npm run contract:update` brings this in.

## Noticed, not fixed
- `package.json` `validate:schema` runs `../validation/check-openrpc.js`, which is missing
  (the script is `json-api/check-openrpc.js`); hits anyone running `npm run validate:schema`.
- `NamingPublishResult.effects` in the contract still says "One entry per target layer", a leftover
  of "both" (same on base); hits readers of the contract.
