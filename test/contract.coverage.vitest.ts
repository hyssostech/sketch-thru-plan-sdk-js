import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { StpRecognizer } from '../src/stprecognizer.ts';

/**
 * STP-2103. Every method and event of the contract is one this SDK sends or handles, or is listed here with the reason
 * it is not. sdk-net has the same check, so neither SDK can fall behind the contract, or the other, without a test
 * saying so.
 */

const read = (...parts: string[]) => fs.readFileSync(path.join(process.cwd(), ...parts), 'utf8');
const CONTRACT = JSON.parse(read('json-api', 'sketch-thru-plan-api.json'));
const names = (list: Array<{ name: string }>) => list.map((m) => m.name);
const SOURCE = ['stprecognizer.ts', 'stpc2simproxy.ts', 'stpconnector.ts'].map((f) => read('src', f)).join('\n');

const NOT_SENT: Record<string, string> = {
  SearchSymbol: 'The contract marks it x-layer client: SymbolSearch searches the symbol index in this process'
};
const NOT_HANDLED: Record<string, string> = {};

const isSent = (name: string) =>
  new RegExp(`(?:informStp|requestStp|writeView|writePhase)\\(\\s*['"]${name}['"]|method: ["']${name}["']`).test(SOURCE);
// Dispatched by name, and subscribed to while its handler is set
const isHandled = (name: string) => {
  if (!new RegExp(`msg\\.method === ['"]${name}['"]`).test(SOURCE)) return false;
  const r = new StpRecognizer({} as any) as any;
  r[`on${name}`] = () => undefined;
  return r.buildSolvables().includes(name);
};

describe('contract coverage (STP-2103)', () => {
  it('every method is sent, or its reason is given', () => {
    expect(names(CONTRACT.methods).filter((n) => !isSent(n) && !(n in NOT_SENT))).toEqual([]);
  });

  it('every event is handled, or its reason is given', () => {
    expect(names(CONTRACT['x-stpEvents']).filter((n) => !isHandled(n) && !(n in NOT_HANDLED))).toEqual([]);
  });

  it('gives a reason only for a contract name that needs one', () => {
    expect(Object.keys(NOT_SENT).filter((n) => !names(CONTRACT.methods).includes(n) || isSent(n))).toEqual([]);
    expect(Object.keys(NOT_HANDLED).filter((n) => !names(CONTRACT['x-stpEvents']).includes(n) || isHandled(n))).toEqual([]);
  });
});
