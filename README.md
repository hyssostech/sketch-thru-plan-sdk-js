# Sketch-thru-Plan Javascript SDK

Sketch-thru-Plan (STP) is a Natural Language Planning Engine that analyzes combined speech and sketches and produces interpretations of user intentions in terms of symbols placed on a map, and higher-level constructs that correlate multiple symbols into intended actions (or tasks).

STP is a *multimodal* system - it produces interpretations based on multiple kinds of user input, most commonly speech and sketch. The interpretations fuse these modalities, for example, identifying a location from the sketch, and the intended semantics from the speech, for instance when a user sketches a line and says "phase line blue". The interpretation of multiple modalities also makes the recognizer more robust through *mutual disambiguation* - if there is high confidence for example that the user sketched an area, rather than a line, then those speech hypotheses that are known to refer to areas are considered more likely, even if they did not rank too well as an independent interpretation of the speech.

STP is a generic engine, which can be configured to provide interpretations in multiple domains. The primary area of application is military planning, supporting fast creation of Courses of Action (COAs). STP enhances user cognition by letting them focus on the creative aspect of planning, keeping focus on the task, not the tool.

Plans designed in STP are executable with little additional user intervention other than the symbol laydown using speech and sketch. The resulting plans are ready to be sent to simulators for adjudication, and to Command and Control (C2) systems.

## Prerequisites

* Sketch-thru-Plan (STP) Engine (v5.9.9+) running on an accessible Windows server or locally (for development)
* Most samples will require a PC or Mac with a working microphone, mouse or stylus

### Which STP releases a version works with

| SDK version | Contract version | Newest STP surface | STP floor | Branch |
|---|---|---|---|---|
| 0.7.0 | 0.9.15 | 5.12.1 | 5.9.9 | `release/5.12` |
| 0.6.16 | 0.4.0 | before 5.12 | 5.9.9 | none |

A version works with every STP release from its floor up, but an older STP does not serve the methods and events that
are newer than it. An app that stays on an older SDK version is not affected by a newer one. See
[Calling an older STP](#calling-an-older-stp).

Each STP release line has one branch in this repository, named after it: every `5.12.x` works from `release/5.12`, and
fixes to a published version of that line are made and tagged there.

Both SDKs, JavaScript and .NET, take the same major.minor version for each STP release line (0.7 for STP 5.12). Patch
numbers may differ: when only one SDK needs a fix, only that one gets a new patch version.

## Accessing the SDK functionality

You can get the SDK from npm:

```
npm install --save sketch-thru-plan-sdk
```

Or you can embed directly as a script using [`jsdelivr`](https://www.jsdelivr.com/package/npm/sketch-thru-plan-sdk). As always, it is recommended that a specific version be used rather than `@latest` to prevent breaking changes from affecting existing code:

```html
<!-- Include _after_ the external services such as the Microsoft Cognitive Services Speech -->
<script src="https://cdn.jsdelivr.net/npm/sketch-thru-plan-sdk@latest/dist/sketch-thru-plan-sdk-bundle-min.js"></script>
```

## Referencing the SDK

The SDK is built as a `UMD` library, and is therefore compatible with plain vanilla (IIFE), AMD and CommonJS. Also included is an ESM bundle (`sketch-thru-plan-sdk-bundle.esm.js`).

When used in vanilla javascript, an `StpSDK` exported global can be used to access the SDK types:

```javascript
const stpsdk = new StpSDK.StpRecognizer(stpconn);
```

In typescript, import `sketch-thru-plan-sdk` after installing via npm:

```javascript
import * as StpSDK from "sketch-thru-plan-sdk";
const stpsdk = new StpSDK.StpRecognizer(stpconn);
```

Or import individual types:

```javascript
import { StpWebSocketsConnector, StpRecognizer, StpSymbol } from "sketch-thru-plan-sdk";
const stpsdk = new StpRecognizer(stpconn);
```

## Building

The SDK source lives under [`src`](src), with tests under [`test`](test).
The samples, quickstart and plugins are a **developer artifact you build
first**: their bundles are generated, not committed, so a fresh clone does not
contain them.

This repository is an npm workspace - install once at the root:

```
npm ci             # install every workspace, once, at the root
npm run build:all  # the SDK, then every plugin
```

```
npm run build         # the SDK alone: clean, tsc, bundle into dist/
npm run build:plugins # the plugins alone
npm test              # the vitest suite
npm run test:coverage
npm run build:docs    # typedoc API documentation
```

See [`CHANGELOG.md`](CHANGELOG.md) for the version history and [`resources.md`](resources.md) for the publish checklist and developer notes.

`build:all` builds the SDK and then every plugin (`npm run build --workspaces`).
Build the SDK alone with `npm run build`, the plugins alone with
`npm run build:plugins`.

Opening a sample page straight from a fresh clone, without building, will fail
to load its plugin bundles.

## Getting started

The [quickstart](quickstart) folder contains introductory examples.

## Samples

The [samples](samples) folder contains examples covering particular aspects of the SDK.

## JSON API

Describes the [JSON API](json-api) that is wrapped by the SDK.

### Symbol search

`SymbolSearch` answers the contract's `SearchSymbol` in the SDK itself - the engine is not asked. It searches a
symbol index ([format](json-api/sketch-thru-plan-symbol-index.schema.json)) that ships with STP, not with this SDK,
so the app provides it:

```javascript
const symbols = await StpSDK.SymbolSearch.load('<url of symbol-index.json>');
const results = symbols.search('lantern');   // best first: key, codes, name, speech, gesture, defaultAffiliation, score
```

`SymbolSearch.fromIndex(json)` takes an index the app already has. Without a readable index both throw
`SymbolIndexUnavailableError` ("symbol index not available: ..."), never an empty answer.

### Unit naming

STP 5.12.1 and later. `getNaming()` reads the naming convention in force: its full difference from the shipped
baseline, and the stamp of each layer in it. `publishNaming(target, layer, baseStamp, checkOnly)` replaces the
`global` or `plan` layer whole, or removes it when `layer` is null. `onNamingChanged` gives the whole convention again
after each change:

```javascript
stpsdk.onNamingChanged = (notice) => showNames(notice);
await stpsdk.connect('MyApp', 10);

const naming = await stpsdk.getNaming();
const base = naming.layers.find((l) => l.layer === 'global')?.stamp; // undefined when the server has no layer yet
const layer = { word_lists: [{ name: 'MISCELLANEOUSDESIGNATORS', mode: 'extend', entries: ['COBALT'] }] };

const check = await stpsdk.publishNaming('global', layer, base, true); // stores nothing: check.effects says what would change
if (check.status === 'check_only') await stpsdk.publishNaming('global', layer, base);
```

A publish that STP answers with `stale_base` (someone published since `base`) or `refused` stores nothing and returns
its result: read `status`.

### Saved views and filters

STP 5.12.1 and later serve plan views (`getPlanViews`, `addPlanView`, `updatePlanView`, `deletePlanView`) and shared
views (`listSharedViews`, `publishSharedView`, `deleteSharedView`). `StpFilter`, `StpSavedFilter` and `StpFilterFile`
read, check and write the filters in them and need no engine. The .NET SDK has the same classes, and a filter file
written by one SDK reads the same in the other.

* When a newer STP wrote a filter this version cannot read, `StpFilterFile` skips that filter and gives the reason in
  `skipped`.
* The typed classes write only what that SDK version knows. A key that a newer STP added to a filter is read past and
  is not written back. A key that must survive an older client comes with a raised entry version: an older SDK then
  skips that filter instead of changing it.
* Skip reasons and validation errors are texts for people. They may be reworded, so do not compare these texts in code.

### Phases

STP 5.12.1 and later. A phase is a named, coloured range of time slots of the plan, shared by everyone in the session:
`getPhases`, `addPhase`, `updatePhase`, `deletePhase`, and the events `onPhaseAdded`, `onPhaseModified` and
`onPhaseDeleted`. The .NET SDK has the same methods, events and model.

```javascript
let phases = new Map();
const read = async () => { phases = new Map((await stpsdk.getPhases()).map((p) => [p.poid, p])); };
stpsdk.onPhaseAdded = stpsdk.onPhaseModified = (poid, phase) => phases.set(poid, phase);
stpsdk.onPhaseDeleted = (poid) => phases.delete(poid);
stpsdk.onNewScenario = read;   // a new or loaded plan drops the old phases without an event for each
await stpsdk.connect('MyApp', 10);
await read();

const added = await stpsdk.addPhase({ name: 'Shape', startTime: 1, endTime: 4 });   // STP gives the id and a colour
if (added.status === 'done') {
  const phase = added.phase;
  phase.endTime = 6;
  const answer = await stpsdk.updatePhase(phase, phase.dbVersion);
  if (answer.status !== 'done') console.warn(answer.message);   // answer.phase is the phase as STP holds it
}
```

* `baseVersion` is the phase's `dbVersion`, as it was when you read the phase you changed. When someone wrote the phase in
  between, STP stores nothing and answers `stale` with their version.
* A refusal (`stale`, `gone`, `name_taken`, `no_scenario`) is an answer, not an error: read `status`. A phase STP cannot
  take, for example one with a blank name, rejects.
* `phase.contains(task)` says whether a task is in the phase. STP does not store that.
* `color` is a name; your app gives it its value. `STP_PHASE_COLORS` has the names this version knows. A later STP may
  send another: show it in a neutral colour, and send it back unchanged.
* An update replaces the whole phase, except `extensions`: leave them out and STP keeps the stored ones.
  To add your own, send back the ones you read with yours among them: what is sent replaces them all, and other clients
  keep their ids there.
* To bring a deleted phase back, add it again under its `poid`.

### Lost connections and sessions

A connection that is lost after `connect` succeeded is retried until it is back or `disconnect()` is called: at once,
then after 1, 2, 5, 10, 20 and 40 seconds, then every 60 seconds. A `connect` that fails is not retried.

`onStpMessage` gets one Error message per loss, "Lost connection to STP. Retrying until it is back; check that the
service is running", when the attempt made at once fails. There is no message when the connection is back.

A session passed to `connect`, or assigned to the connector's `sessionId`, is the one registered again. Assigned while
connected, it takes effect at the next registration. A client that named none sends none, and so follows the default
session in force each time it registers.

### Calling an older STP

A method that the connected STP does not serve rejects with `StpMethodNotServedError`:

```javascript
try {
  await stpsdk.getNaming();
} catch (e) {
  if (e instanceof StpSDK.StpMethodNotServedError) {
    // "This STP does not serve GetNaming. STP 5.12.1 is the first release that does. ..."
    console.warn(e.method, e.firstRelease, e.engineReason);
  } else throw e;
}
```

* When STP refuses without a reason, the error has the same type, and its message gives this as the likely cause.
* Any other refusal is a `StpRefusalError` with STP's own text. `StpMethodNotServedError` extends it.
* A request STP never answers times out, and the message names the method.
* An event is not refused: an older STP just never sends it. Before relying on `onNamingChanged`, call `getNaming`; before
  the plan view events, `getPlanViews`; before `onSharedViewChanged`, `listSharedViews`; before the phase events, `getPhases`.
* A method that sends without waiting for an answer cannot report that an older STP ignored it.

`stpReleaseServing('NamingChanged')` returns the first STP release that serves a method or event, or `undefined` when no
public release note says. The full table is
[sketch-thru-plan-releases.json](json-api/sketch-thru-plan-releases.json).

## Plugins and reusable components

Components that can be swapped and/or reused are described in [plugins](plugins):

### Speech recognition

STP apps can be configured to use an extensible set of speech recognizers, encapsulated as plugins. The following plugins are available in source code and as packages:

a. Microsoft Cognitive Services Speech recognizer - `@hyssostech/azurespeech-plugin` - <https://www.npmjs.com/package/@hyssostech/azurespeech-plugin>

b. Amazon Transcribe Speech recognizer - `@hyssostech/awsspeech-plugin` - <https://www.npmjs.com/package/@hyssostech/awsspeech-plugin>

c. Vosk Offline Speech recognizer - `@hyssostech/voskspeech-plugin` - <https://www.npmjs.com/package/@hyssostech/voskspeech-plugin>


### Maps

STP is map‑agnostic: any mapping library can be used as the sketching surface as long as latitude/longitude coordinates (decimal degrees) are available for user input and feature placement.  The following plugins are available in source code and as packages:

d. Leaflet  - `@hyssostech/leaflet-plugin` - <https://www.npmjs.com/package/@hyssostech/leaflet-plugin>

e. ArcGIS  - `@hyssostech/arcgis-plugin` - <https://www.npmjs.com/package/@hyssostech/arcgis-plugin>

f. Google Maps (requires a key)  - `@hyssostech/googlemaps-plugin` - <https://www.npmjs.com/package/@hyssostech/googlemaps-plugin>


### Renderers

Similarly to maps and speech recognizers, renderers can be swapped via plugins.

g. MilSymJS - `@hyssostech/milsymjs-plugin` - <https://www.npmjs.com/package/@hyssostech/milsymjs-plugin>

STP's MilSymJS renderer combines the capabilities of two open source renderers,:

* [Spatial Illusions milsymbol](https://github.com/spatialillusions/milsymbol) renders single‑point symbols to SVG, including anchors and hit‑shapes.
* [Mission Command mil‑sym‑js](https://github.com/missioncommand/mil-sym-ts/wiki/2525C-Renderer-Overview)

STP's JmsRenderer adds robust SVG label rendering (font, outline, rotation) and anchor/hit‑shape computation not available in the baseline multipoint renderer.

### Connectors

b. Connection to STP via WebSockets - that is the standard, built into the SDK as `StpWebSocketsConnector`.
The source code is available within the repository as a sample to illustrate how custom connectors can be developed to extend STP, in case the STP Server is running behind a different infrastructure, for example some queueing mechanism.


## Verifying a release

Every published version of this package carries a genuine SLSA v1 provenance
attestation. It is minted by npm Trusted Publishing (OIDC) from
`.github/workflows/publish-sdk.yml`, and it has been produced since 0.6.14 -
you do not need to wait for anything to start checking it.

Check the version you installed:

```sh
npm view sketch-thru-plan-sdk@<version> dist.attestations
```

Or check every installed package in one pass, this one included:

```sh
npm audit signatures
```

That proves the registry holds a signed statement that a specific workflow, in
this repository, at a specific commit, built the exact tarball the registry is
serving. It does **not** prove the source that went in was good - no
attestation can.

Release tags additionally publish a `SHA256SUMS` manifest, an SBOM and a
vulnerability scan as GitHub Release assets. The full procedure - and, for
each check, what it does *not* prove - is in
[VERIFYING.md](https://github.com/hyssostech/sketch-thru-plan-sdk-js/blob/main/VERIFYING.md).
It is linked rather than reproduced because it is not part of the npm tarball.

## Reference

[Sketch-Thru-Plan SDK Documentation](https://hyssostech.github.io/sketch-thru-plan-sdk-docs/)

[API Reference](https://hyssostech.github.io/sketch-thru-plan-sdk-docs/docs/api/)

[MIL-STD-2525D Joint Military Symbology](https://www.jcs.mil/Portals/36/Documents/Doctrine/Other_Pubs/ms_2525d.pdf)
