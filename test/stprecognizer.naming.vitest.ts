import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { StpRecognizer } from '../src/stprecognizer.ts';
import { StpWebSocketsConnector } from '../src/stpconnector.ts';
import type { IStpConnector } from '../src/interfaces/IStpConnector';
import type { NamingCustomization, NamingNotice } from '../src/index.ts';

/**
 * STP-2103: the naming convention, as the .NET SDK has it. test/fixtures/stp-naming-answers.json is recorded from the
 * engine's own code, and is byte for byte the file sdk-net's NamingTests replays: each step's request, STP's answer and
 * what another client hears. Nothing STP sends is written here.
 */

type Json = Record<string, any>;
const file = (...parts: string[]) => fs.readFileSync(path.join(process.cwd(), ...parts), 'utf8');
const RECORDING = file('test', 'fixtures', 'stp-naming-answers.json').replace(/\r\n/g, '\n');
const RECORDED: Json = JSON.parse(RECORDING);
const CONTRACT: Json = JSON.parse(file('json-api', 'sketch-thru-plan-api.json'));
const stepOf = (name: string): Json => RECORDED.steps.find((s: Json) => s.name === name)!;

type Wire = IStpConnector & { sent: Json[]; solvables: string[] };

// A connector that answers as the WebSockets one does: a refused request rejects with the reason.
const wire = (step?: Json): Wire => {
  const w: Wire = {
    name: undefined,
    isConnected: false,
    sent: [],
    solvables: [],
    onInform: undefined,
    onRequest: undefined,
    onError: undefined,
    connect: async (_name, solvables) => {
      Object.assign(w, { isConnected: true, solvables });
      return 'S';
    },
    disconnect: async () => undefined,
    inform: async () => undefined,
    request: async (msg: string) => {
      w.sent.push(JSON.parse(msg));
      if (!step!.success) throw StpWebSocketsConnector.refusalError(step!.result);
      return step!.result;
    }
  };
  return w;
};

const CAT: NamingCustomization = {
  word_lists: [{ name: 'MISCELLANEOUSDESIGNATORS', mode: 'extend', entries: ['CAT'] }]
};

/** The SDK call each recorded request stands for. */
const CALLS: Record<string, (r: StpRecognizer) => Promise<unknown>> = {
  get: (r) => r.getNaming(),
  'get, plan publish pending': (r) => r.getNaming(),
  'publish plan': (r) => r.publishNaming('plan', CAT),
  'publish plan, no scenario': (r) => r.publishNaming('plan', CAT),
  'publish global, no layer': (r) => r.publishNaming('global', null),
  'publish plan, stale base': (r) => r.publishNaming('plan', CAT, 'vSTAMP3'),
  'publish plan, check only': (r) => r.publishNaming('plan', null, 'vSTAMP5', true)
};

describe('naming calls (STP-2103)', () => {
  it('replays the recording sdk-net replays', () => {
    // The hash sdk-net's TestData/Naming/README.md gives for its copy
    expect(createHash('sha256').update(RECORDING).digest('hex')).toBe(
      '1779e73dd361c6b015db762b6ab2516ba474f690cdc0cca313149c7a49c31143'
    );
  });

  it('has a call for every recorded step', () => {
    expect(RECORDED.steps.map((s: Json) => s.name)).toEqual(Object.keys(CALLS));
  });

  // stale_base and refused are answered with success=false: they are results to act on, so they are returned too
  it.each(Object.keys(CALLS))('%s: sends the recorded request and gives the recorded answer', async (name) => {
    const step = stepOf(name);
    const c = wire(step);
    expect(await CALLS[name](new StpRecognizer(c))).toEqual(step.result);
    expect(c.sent).toEqual([step.request]);
  });

  it.each(['GetNaming', 'PublishNaming'])('%s: sends only parameters the contract has', (method) => {
    const known = CONTRACT.methods.find((m: Json) => m.name === method).params.map((p: Json) => p.name);
    const sent = RECORDED.steps.filter((s: Json) => s.request.method === method).flatMap((s: Json) => Object.keys(s.request.params));
    expect(sent.filter((p: string) => !known.includes(p))).toEqual([]);
  });

  it.each([
    ['a reason with no naming answer', 'the engine is shutting down'],
    ['an object that is not a naming answer', { message: 'the engine is shutting down' }]
  ])('a publish refused with %s is thrown', async (_what, result) => {
    const r = new StpRecognizer(wire({ success: false, result }));
    await expect(r.publishNaming('plan', CAT)).rejects.toThrow('the engine is shutting down');
  });
});

describe('NamingChanged (STP-2103)', () => {
  const heard: Json[] = RECORDED.steps.flatMap((s: Json) => s.peerHears);

  it('is in the recording', () => {
    expect(heard.length).toBeGreaterThan(0);
    expect(new Set(heard.map((m) => m.method))).toEqual(new Set(['NamingChanged']));
  });

  it('gives the handler the notice another client hears', async () => {
    const c = wire();
    const r = new StpRecognizer(c);
    const notices: NamingNotice[] = [];
    r.onNamingChanged = (notice) => notices.push(notice);
    await r.connect('test', 1);
    heard.forEach((m) => c.onInform!(JSON.stringify(m)));
    expect(notices).toEqual(heard.map((m) => m.params));
  });

  it('drops one without a stamp, as sdk-net does', async () => {
    const c = wire();
    const r = new StpRecognizer(c);
    const notices: NamingNotice[] = [];
    r.onNamingChanged = (notice) => notices.push(notice);
    await r.connect('test', 1);
    const { stamp: _stamp, ...params } = heard[0].params;
    c.onInform!(JSON.stringify({ method: 'NamingChanged', params }));
    expect(notices).toEqual([]);
  });

  it('is subscribed to only while it is handled', async () => {
    const without = wire();
    await new StpRecognizer(without).connect('test', 1);
    expect(without.solvables).not.toContain('NamingChanged');

    const having = wire();
    const r = new StpRecognizer(having);
    r.onNamingChanged = () => undefined;
    await r.connect('test', 1);
    expect(having.solvables).toContain('NamingChanged');
  });
});
