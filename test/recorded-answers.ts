import * as fs from 'node:fs';
import * as path from 'node:path';
import { StpWebSocketsConnector } from '../src/stpconnector.ts';
import type { IStpConnector } from '../src/interfaces/IStpConnector';

/** What the tests that replay STP's recorded answers share (saved views, phases). */

export type Json = Record<string, any>;
export const read = (...file: string[]): Json => JSON.parse(fs.readFileSync(path.join(process.cwd(), ...file), 'utf8'));
export const CONTRACT = read('json-api', 'sketch-thru-plan-api.json');

export type Wire = IStpConnector & { sent: Json[]; solvables: string[] };

/** A connector that answers with the step's recorded answer, as the WebSockets one does: a refused request rejects with the reason. */
export const wire = (step?: Json): Wire => {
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

const resolve = (s: Json): Json => (s.$ref ? CONTRACT.components.schemas[s.$ref.replace('#/components/schemas/', '')] : s);
const typeOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);

/** Where `value` breaks `schema`; a property the schema does not list is a breach too. */
function breaches(value: any, raw: Json, at: string): string[] {
  const schema = resolve(raw);
  if (schema.oneOf) return schema.oneOf.some((s: Json) => breaches(value, s, at).length === 0) ? [] : [`${at}: no oneOf fits`];
  if (schema.type && ![schema.type].flat().includes(typeOf(value))) return [`${at}: ${typeOf(value)} is not ${schema.type}`];
  if (schema.enum && !schema.enum.includes(value)) return [`${at}: ${value} is not listed`];
  if (typeOf(value) === 'array') return value.flatMap((v: any, i: number) => breaches(v, schema.items, `${at}[${i}]`));
  if (typeOf(value) !== 'object') return [];
  const missing = (schema.required ?? []).filter((k: string) => !(k in value)).map((k: string) => `${at}.${k} is missing`);
  if (!schema.properties) return missing;
  return [...missing, ...Object.keys(value).flatMap((k) =>
    k in schema.properties ? breaches(value[k], schema.properties[k], `${at}.${k}`) : [`${at}.${k} is not in the contract`])];
}
const paramBreaches = (params: Json, declared: Json[], at: string) =>
  breaches(params, { type: 'object', properties: Object.fromEntries(declared.map((p) => [p.name, p.schema])) }, at);

/** Where a recorded step's request, answer and events do not fit the contract. A step without a request holds events only. */
export function stepBreaches(step: Json): string[] {
  const bad: string[] = [];
  const method = step.request && CONTRACT.methods.find((m: Json) => m.name === step.request.method);
  if (step.request && !method) return [`${step.request.method} is not in the contract`];
  if (method) {
    bad.push(...paramBreaches(step.request.params, method.params, 'params'));
    if (step.success) bad.push(...breaches(step.result, method.result.schema, 'result'));
  }
  for (const e of step.peerHears) {
    if (method && !method['x-stpEmits'].some((x: Json) => x.event === e.method)) bad.push(`${method.name} does not list ${e.method}`);
    const event = CONTRACT['x-stpEvents'].find((x: Json) => x.name === e.method);
    if (!event) {
      bad.push(`${e.method} is not in the contract`);
      continue;
    }
    bad.push(...paramBreaches(e.params, event.params, e.method));
    const [has, declared] = [Object.keys(e.params), event.params.map((p: Json) => p.name)].map((l) => l.join(', '));
    if (has !== declared) bad.push(`${e.method} has ${has}, not ${declared}`);
  }
  return bad;
}
