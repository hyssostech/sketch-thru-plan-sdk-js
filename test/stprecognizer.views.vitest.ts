import { describe, it, expect } from 'vitest';
import { StpRecognizer } from '../src/stprecognizer.ts';
import { StpFilter, StpSavedFilter, StpStoredView } from '../src/filters/index.ts';
import { CONTRACT, read, stepBreaches, wire, type Json } from './recorded-answers.ts';

/**
 * STP-1821 D: the saved views of This plan and of the Shared library. test/fixtures/stp-view-answers.json is recorded from
 * the engine's own code (STP, Keeper.Tests ViewBridgeTests): each step's request, STP's answer and what another client of
 * the session hears. These tests replay it: nothing STP sends is written here.
 */

const RECORDED = read('test', 'fixtures', 'stp-view-answers.json');
const stepOf = (name: string): Json => RECORDED.steps.find((s: Json) => s.name === name)!;

const friend = StpFilter.parse('{"op":"eq","attr":"affiliation","value":"friend"}');
const hostile = StpFilter.parse('{"op":"eq","attr":"affiliation","value":"hostile"}');
const named = (id: string, name: string, filter = friend, description: string | null = null) =>
  new StpSavedFilter(id, name, description, filter);

/** The SDK call each recorded request stands for. */
const CALLS: Record<string, (r: StpRecognizer) => Promise<unknown>> = {
  add: (r) => r.addPlanView(named('v1', 'Friends', friend, 'Ours')),
  get: (r) => r.getPlanViews(),
  update: (r) => r.updatePlanView(named('v1', 'Foes', hostile), 'vSTAMP1'),
  'update, stale': (r) => r.updatePlanView(named('v1', 'Mine'), 'vSTAMP1'),
  'update, blank stamp': (r) => r.updatePlanView(named('v1', 'Mine'), ''),
  delete: (r) => r.deletePlanView('v1', 'vSTAMP2'),
  'delete, gone': (r) => r.deletePlanView('v1', 'vSTAMP2'),
  publish: (r) => r.publishSharedView(named('s1', 'Friends')),
  'publish, name taken': (r) => r.publishSharedView(named('s2', 'FRIENDS')),
  'publish, plan only': (r) => r.publishSharedView(StpStoredView.of(stepOf('publish, plan only').request.params.view).toSavedFilter()!),
  list: (r) => r.listSharedViews(),
  'delete shared': (r) => r.deleteSharedView('s1', 'vSTAMP3')
};

describe('saved view verbs (STP-1821)', () => {
  it('has a call for every recorded step', () => {
    expect(RECORDED.steps.map((s: Json) => s.name)).toEqual(Object.keys(CALLS));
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

  it('a stale answer is a result to act on: the view as STP holds it, read as a saved view', async () => {
    const r = new StpRecognizer(wire(stepOf('update, stale')));
    const answer = await r.updatePlanView(named('v1', 'Mine'), 'vSTAMP1');
    expect(answer.status).toBe('stale');
    const now = answer.view!.toSavedFilter()!;
    expect([now.id, now.name, now.filter!.toJson()]).toEqual(['v1', 'Foes', hostile.toJson()]);
  });

  it('a view that cannot be saved is refused before anything is sent', async () => {
    const c = wire(stepOf('add'));
    await expect(new StpRecognizer(c).addPlanView(named('v1', ' '))).rejects.toThrow('it has no name');
    expect(c.sent).toEqual([]);
  });
});

describe('a stored view', () => {
  const stored = () => structuredClone(stepOf('get').result[0]) as Json;

  it("takes the record's name, not the entry's: a rename changes only that", () => {
    const view = StpStoredView.of({ ...stored(), name: 'Blue' });
    expect(view.toSavedFilter()!.name).toBe('Blue');
  });

  it('is kept, and holds no saved view, when its entry is damaged or newer than this SDK', () => {
    expect(StpStoredView.of({ ...stored(), filter: null }).toSavedFilter()).toBeNull();
    const newer = StpStoredView.of({ ...stored(), filter: { ...stored().filter, v: 99 } });
    expect(newer.toSavedFilter()).toBeNull();
    expect(newer.filter!.v).toBe(99);
  });
});

describe('saved view events (STP-1821)', () => {
  const HANDLERS = ['onPlanViewAdded', 'onPlanViewModified', 'onPlanViewDeleted', 'onSharedViewChanged'] as const;
  const listening = async () => {
    const c = wire();
    const heard: Record<string, unknown[][]> = {};
    const r = new StpRecognizer(c);
    for (const h of HANDLERS) (r as Json)[h] = (...args: unknown[]) => (heard[h] ??= []).push(args);
    await r.connect('Svc', 1);
    return { c, heard };
  };

  it('are subscribed by the names the engine sends', async () => {
    const { c } = await listening();
    const sent = new Set(RECORDED.steps.flatMap((s: Json) => s.peerHears.map((e: Json) => e.method)));
    expect(sent.size).toBe(4);
    expect(c.solvables).toEqual(expect.arrayContaining([...sent]));
  });

  it('reach their handlers with what the engine sent', async () => {
    const { c, heard } = await listening();
    for (const s of RECORDED.steps) for (const e of s.peerHears) c.onInform!(JSON.stringify(e));
    const view = (name: string) => StpStoredView.of(stepOf(name).result.view);
    expect(heard).toEqual({
      onPlanViewAdded: [['v1', view('add'), false, undefined]],
      onPlanViewModified: [['v1', view('update'), false, undefined]],
      onPlanViewDeleted: [['v1', false, undefined]],
      onSharedViewChanged: [['added', 's1', view('publish')], ['deleted', 's1', null]]
    });
    expect(heard.onPlanViewAdded[0][1]).toBeInstanceOf(StpStoredView);
  });
});

describe('the contract says what the engine sends (STP-1821)', () => {
  it.each(RECORDED.steps.map((s: Json) => [s.name, s]))('%s: request, answer and events fit it', (_name, step: any) => {
    expect(stepBreaches(step)).toEqual([]);
  });

  it("lists the engine's own statuses", () => {
    expect(CONTRACT.components.schemas.PlanViewResult?.properties.status.enum).toEqual(RECORDED.planStatuses);
    expect(CONTRACT.components.schemas.SharedViewResult?.properties.status.enum).toEqual(RECORDED.sharedStatuses);
  });
});
