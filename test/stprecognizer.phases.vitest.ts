import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';
import { StpRecognizer } from '../src/stprecognizer.ts';
import { StpFilterPart } from '../src/filters/index.ts';
import { STP_PHASE_COLORS, StpPhase, type StpPhaseInput, type StpPhaseOutcome } from '../src/stpphases.ts';
import { CONTRACT, read, stepBreaches, wire, type Json } from './recorded-answers.ts';

/**
 * STP-2100: the phases of the plan. test/fixtures/stp-phase-answers.json is recorded from the engine's own code (STP,
 * Keeper.Tests PhaseBridgeTests): each step's request, STP's answer and what another client of the session hears. These
 * tests replay it: nothing STP sends is written here.
 */

const RECORDED = read('test', 'fixtures', 'stp-phase-answers.json');
const stepOf = (name: string): Json => RECORDED.steps.find((s: Json) => s.name === name)!;
const phase = (poid: string, name: string, startTime: number, endTime: number, color: string, description = 'Shape'): StpPhaseInput =>
  ({ poid, name, startTime, endTime, color, description });
/** What STP's REST connector keeps on a phase: without the posted values a re-post would undo a planner's change of them. */
const CONNECTOR_KEYS = {
  phase_id: 'plan-7',
  phase_posted_name: 'Phase 1',
  phase_posted_color: 'magenta',
  phase_posted_description: 'Shape'
};
/** The phase another client stored with a colour this SDK does not know. */
const later = () => stepOf('a phase whose colour only a later STP knows, stored by another client').peerHears[0].params.phase;

/** The SDK call each recorded request stands for. */
const CALLS: Record<string, (r: StpRecognizer) => Promise<unknown>> = {
  'get, none': (r) => r.getPhases(),
  add: (r) => r.addPhase({ ...phase('p1', 'Phase 1', 1, 4, 'magenta'), extensions: CONNECTOR_KEYS }),
  'add, id and colour left to STP': (r) => r.addPhase({ name: 'Phase 2', startTime: 5, endTime: 9 }),
  'add, name taken': (r) => r.addPhase(phase('p3', 'PHASE 1', 2, 5, 'teal')),
  'add, unknown colour': (r) => r.addPhase(phase('p3', 'Phase 3', 2, 5, 'blue')),
  get: (r) => r.getPhases(),
  'update, extensions left out': (r) => r.updatePhase(phase('p1', 'Seize', 2, 6, 'indigo', 'Seize the bridge'), 'vVERSION1'),
  'update, stale': (r) => r.updatePhase(phase('p1', 'Mine', 2, 5, 'teal'), 'vVERSION1'),
  'update, blank version': (r) => r.updatePhase(phase('p1', 'Mine', 2, 5, 'teal'), ''),
  'update, renamed as it was read': (r) => {
    const read = StpPhase.of(stepOf('undo of the update, by the engine').peerHears[0].params.phase);
    return r.updatePhase(Object.assign(read, { name: 'Breach' }), read.dbVersion);
  },
  'delete, stale': (r) => r.deletePhase('p1', 'vVERSION3'),
  delete: (r) => r.deletePhase('p1', 'vVERSION4'),
  'delete, gone': (r) => r.deletePhase('p1', 'vVERSION4'),
  'update, gone': (r) => r.updatePhase(phase('p1', 'Seize', 2, 5, 'teal'), 'vVERSION4'),
  "add under a deleted phase's id": (r) => r.addPhase(phase('p1', 'Phase 1', 1, 4, 'magenta')),
  // The phase as this SDK read it, moved: its colour goes back unchanged, and what STP alone writes is not sent
  'update, the stored colour sent back': (r) => {
    const read = StpPhase.of(later());
    return r.updatePhase(Object.assign(read, { startTime: 7 }), read.dbVersion);
  },
  'add, no plan': (r) => r.addPhase(phase('p1', 'Phase 1', 2, 5, 'teal'))
};

describe('phase verbs (STP-2100)', () => {
  it('has a call for every recorded request', () => {
    expect(RECORDED.steps.filter((s: Json) => s.request).map((s: Json) => s.name)).toEqual(Object.keys(CALLS));
  });

  it.each(Object.keys(CALLS))('%s: sends the recorded request and gives the recorded answer', async (name) => {
    const step = stepOf(name);
    const c = wire(step);
    const call = CALLS[name](new StpRecognizer(c));
    if (step.success) {
      expect(JSON.parse(JSON.stringify(await call))).toEqual(step.result);
    } else {
      await expect(call).rejects.toThrow(step.result);
    }
    expect(c.sent).toEqual([step.request]);
  });

  it.each([
    ['update, extensions left out', undefined],
    ['update, renamed as it was read', CONNECTOR_KEYS]
  ])("%s: a planner's change keeps the keys of the REST connector", async (name, sent) => {
    const c = wire(stepOf(name));
    const answer = (await CALLS[name](new StpRecognizer(c))) as StpPhaseOutcome;
    expect(answer.phase!.name).not.toBe(CONNECTOR_KEYS.phase_posted_name);
    expect(answer.phase!.extensions).toEqual(CONNECTOR_KEYS);
    expect((c.sent[0] as Json).params.phase.extensions).toEqual(sent);
  });

  it('a stale answer is a result to act on: the phase as STP holds it, with the version to send', async () => {
    const answer = await new StpRecognizer(wire(stepOf('update, stale'))).updatePhase(phase('p1', 'Mine', 2, 5, 'teal'), 'vVERSION1');
    expect(answer.status).toBe('stale');
    expect(answer.phase).toBeInstanceOf(StpPhase);
    expect([answer.phase!.name, answer.phase!.dbVersion]).toEqual(['Seize', 'vVERSION3']);
  });
});

describe('phase events (STP-2100)', () => {
  const HANDLERS = ['onPhaseAdded', 'onPhaseModified', 'onPhaseDeleted'] as const;
  const listening = async () => {
    const c = wire();
    const heard: [string, ...unknown[]][] = [];
    const r = new StpRecognizer(c);
    for (const h of HANDLERS) (r as Json)[h] = (...args: unknown[]) => heard.push([h, ...args]);
    await r.connect('Svc', 1);
    return { c, heard };
  };
  const sent: Json[] = RECORDED.steps.flatMap((s: Json) => s.peerHears);

  it('are subscribed by the names the engine sends', async () => {
    const { c } = await listening();
    expect(c.solvables).toEqual(expect.arrayContaining(sent.map((e) => e.method)));
    expect(new Set(sent.map((e) => e.method)).size).toBe(HANDLERS.length);
  });

  it('reach their handlers with what the engine sent, an unknown colour and an undo included', async () => {
    const { c, heard } = await listening();
    for (const e of sent) c.onInform!(JSON.stringify(e));
    expect(JSON.parse(JSON.stringify(heard))).toEqual(sent.map(({ method, params: p }) =>
      [`on${method}`, p.poid, ...('phase' in p ? [p.phase] : []), p.isUndo, null])); // null: undefined, no batch
    for (const args of heard) if (args[0] !== 'onPhaseDeleted') expect(args[2]).toBeInstanceOf(StpPhase);
    expect(heard.some((args) => args[0] === 'onPhaseModified' && args[3] === true)).toBe(true);
    expect(heard.some((args) => (args[2] as StpPhase)?.color === later().color)).toBe(true);
    expect(STP_PHASE_COLORS).not.toContain(later().color);
  });

  it('carry the batch they arrived in', async () => {
    const { c, heard } = await listening();
    const added = structuredClone(stepOf('add').peerHears[0]);
    added.params.batchId = 'b1';
    c.onInform!(JSON.stringify(added));
    expect(heard[0][4]).toBe('b1');
  });
});

describe('a phase', () => {
  it.each(RECORDED.contains.map((r: Json) => [JSON.stringify(r), r]))('contains a task as STP says: %s', (_name, row: any) => {
    const p = StpPhase.of({ ...stepOf('add').result.phase, startTime: row.startTime, endTime: row.endTime });
    expect(p.contains({ startTime: row.taskStart, endTime: row.taskEnd })).toBe(row.contains);
  });

  it('contains a task that has no times, and no task at all', () => {
    const p = StpPhase.of(stepOf('add').result.phase);
    expect([p.contains({ startTime: undefined, endTime: undefined }), p.contains(null)]).toEqual([true, true]);
  });

  // The plan's phases that a phases part names, found as StpPickedPhase says, and the tasks they contain: STP's own answer.
  it.each(RECORDED.partShows.map((r: Json) => [r.name, r]))('a phases part shows what STP shows: %s', (_name, row: any) => {
    const part = StpFilterPart.from({ kind: 'phases', items: row.picked });
    const plan: StpPhase[] = row.plan.map((p: any) => StpPhase.of(p));
    const picked = part.pickedPhases.flatMap((k) => {
      const same = plan.filter((p) => p.poid === k.id);
      return same.length > 0 ? same : plan.filter((p) => p.name.toLowerCase() === k.name.toLowerCase());
    });
    const found = plan.filter((p) => picked.includes(p));
    expect(found.map((p) => p.poid)).toEqual(row.found);
    expect(row.tasks.filter((t: Json) => found.some((p) => p.contains(t))).map((t: Json) => t.id)).toEqual(row.shows);
  });
});

describe('the contract says what the engine sends (STP-2100)', () => {
  it.each(RECORDED.steps.map((s: Json) => [s.name, s]))('%s: request, answer and events fit it', (_name, step: any) => {
    expect(stepBreaches(step)).toEqual([]);
  });

  it("lists the engine's own statuses and colours", () => {
    const { Phase, PhaseInput, PhaseResult } = CONTRACT.components.schemas;
    expect(PhaseResult.properties.status.enum).toEqual(RECORDED.statuses);
    expect(Phase.properties.color['x-stpKnownValues']).toEqual(RECORDED.colorNames);
    expect(PhaseInput.properties.color['x-stpKnownValues']).toEqual(RECORDED.colorNames);
    expect(STP_PHASE_COLORS).toEqual(RECORDED.colorNames);
  });
});

/**
 * The phase surface of the contract and of this SDK, one line for each method, event, field, status and colour. sdk-net
 * makes the same two lists (PhaseParityTests), so what one SDK lacks, or has alone, fails there or here.
 */
describe('phase parity (STP-2100)', () => {
  const contractSurface = (): string[] => {
    const named = (list: Json[]) => list.filter((m) => m.name.includes('Phase'));
    const line = (kind: string) => (m: Json) => `${kind} ${m.name}(${m.params.map((p: Json) => p.name).join(', ')})`;
    const { Phase, PhaseInput, PhaseResult } = CONTRACT.components.schemas;
    const fields = (prefix: string, schema: Json) => Object.keys(schema.properties).map((f) => `${prefix}.${f}`);
    return [
      ...named(CONTRACT.methods).map(line('method')),
      ...named(CONTRACT['x-stpEvents']).map(line('event')),
      ...fields('field StpPhase', Phase),
      ...fields('sends StpPhase', PhaseInput),
      ...fields('field StpPhaseOutcome', PhaseResult),
      ...PhaseResult.properties.status.enum.map((s: string) => `status ${s}`),
      ...Phase.properties.color['x-stpKnownValues'].map((c: string) => `color ${c}`),
      'client StpPhase.contains(task)' // worked out in the client: the contract's Phase says how
    ].sort();
  };

  const sdkSurface = async (): Promise<string[]> => {
    const parse = (file: string) =>
      ts.createSourceFile(file, fs.readFileSync(path.join(process.cwd(), 'src', file), 'utf8'), ts.ScriptTarget.Latest, true);
    const declared = (file: string, name: string): any =>
      parse(file).statements.find((s: any) => s.name?.text === name) ?? expect.fail(`${file} has no ${name}`);
    const nameOf = (n: any): string => n.name.text;
    const params = (n: any) => n.parameters.map(nameOf).filter((p: string) => p !== 'timeout').join(', ');
    const isPublic = (m: any) => !m.modifiers?.some((k: any) => [ts.SyntaxKind.PrivateKeyword, ts.SyntaxKind.StaticKeyword].includes(k.kind));
    const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
    const lines: string[] = [];
    for (const m of declared('stprecognizer.ts', 'StpRecognizer').members.filter((x: any) => x.name?.text.includes('Phase') && isPublic(x))) {
      if (ts.isMethodDeclaration(m)) lines.push(`method ${capital(nameOf(m))}(${params(m)})`);
      // onPhaseAdded: ((poid, ...) => void) | undefined
      else lines.push(`event ${nameOf(m).slice(2)}(${params((m as any).type.types[0].type)})`);
    }
    for (const m of declared('stpphases.ts', 'StpPhase').members.filter(isPublic))
      lines.push(ts.isMethodDeclaration(m) ? `client StpPhase.${nameOf(m)}(${params(m)})` : `field StpPhase.${nameOf(m)}`);
    for (const m of declared('stpphases.ts', 'StpPhaseOutcome').members) lines.push(`field StpPhaseOutcome.${nameOf(m)}`);
    for (const t of declared('stpphases.ts', 'StpPhaseStatus').type.types) lines.push(`status ${t.literal.text}`);
    lines.push(...STP_PHASE_COLORS.map((c) => `color ${c}`));
    const c = wire(stepOf('add'));
    await new StpRecognizer(c).addPhase(StpPhase.of(stepOf('add').result.phase)); // it holds every field
    lines.push(...Object.keys(c.sent[0].params.phase).map((k) => `sends StpPhase.${k}`));
    return lines.sort();
  };

  it('this SDK has the phase surface of the contract, no less and no more', async () => {
    const surface = await sdkSurface();
    // For a person who wants to compare the two SDKs' lists by eye
    if (process.env.STP_PHASE_SURFACE) fs.writeFileSync(process.env.STP_PHASE_SURFACE, surface.join('\n') + '\n');
    expect(surface).toEqual(contractSurface());
  });
});
