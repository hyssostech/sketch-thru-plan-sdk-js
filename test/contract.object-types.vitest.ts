import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * STP-1473. JSON Schema applies `properties` only to an object, so a schema with properties but no
 * `"type": "object"` accepts any other value - a string included. A tool generator (stp-mcp) that
 * validates arguments against this contract then lets a string through where an object goes, and
 * the engine drops it. Every schema node in the contract that has properties says it is an object:
 * `type` is "object" or a list that holds "object". A missing type and a wrong type both fail.
 * The walk covers the components, every method's params and result, and the x-stpEvents payloads.
 */

const CONTRACT = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'json-api', 'sketch-thru-plan-api.json'), 'utf8'),
);

type Walk = { bad: string[]; visited: number };

function saysObject(type: unknown): boolean {
  return type === 'object' || (Array.isArray(type) && type.includes('object'));
}

function walk(node: unknown, where: string, out: Walk = { bad: [], visited: 0 }): Walk {
  if (Array.isArray(node)) node.forEach((n, i) => walk(n, `${where}[${i}]`, out));
  else if (node && typeof node === 'object') {
    out.visited++;
    const o = node as Record<string, unknown>;
    if (o.properties && typeof o.properties === 'object' && !Array.isArray(o.properties) && !saysObject(o.type)) {
      out.bad.push(`${where} (type: ${JSON.stringify(o.type)})`);
    }
    for (const [k, v] of Object.entries(o)) walk(v, `${where}.${k}`, out);
  }
  return out;
}

/** The regions the guard must cover. Each is walked on its own, so a region that walks nothing fails. */
function regions(contract: any): Record<string, unknown> {
  const methods = contract.methods as Array<Record<string, unknown>>;
  return {
    components: contract.components,
    'methods.params': methods.map((m) => m.params),
    'methods.result': methods.filter((m) => m.result !== undefined).map((m) => m.result),
    'x-stpEvents': contract['x-stpEvents'],
  };
}

describe('contract object types (STP-1473)', () => {
  it('walks the components, every method params and result, and every event', () => {
    expect(Object.keys(CONTRACT.components.schemas).length).toBeGreaterThan(20);
    expect(CONTRACT.methods.length).toBeGreaterThan(50);
    expect(CONTRACT.methods.filter((m: any) => m.result !== undefined).length).toBeGreaterThan(20);
    expect(CONTRACT['x-stpEvents'].length).toBeGreaterThan(20);
    for (const [name, region] of Object.entries(regions(CONTRACT))) {
      expect(walk(region, name).visited, name).toBeGreaterThan(0);
    }
  });

  it('types every schema node that has properties as an object', () => {
    for (const [name, region] of Object.entries(regions(CONTRACT))) {
      expect(walk(region, name).bad, name).toEqual([]);
    }
    expect(walk(CONTRACT, 'contract').bad).toEqual([]);
  });

  // The guard itself: in each region, a node with properties and a missing or wrong type is caught.
  const BAD_TYPES: unknown[] = [undefined, 'string', 'array', ['string', 'null'], 'Object'];
  const PLANT: Record<string, (c: any, s: Record<string, unknown>) => void> = {
    components: (c, s) => { c.components.schemas.__planted = s; },
    'methods.params': (c, s) => { c.methods[0].params.push({ name: 'planted', schema: s }); },
    'methods.result': (c, s) => { c.methods.find((m: any) => m.result).result.schema = s; },
    'x-stpEvents': (c, s) => { c['x-stpEvents'][0].params = [{ name: 'planted', schema: s }]; },
  };
  for (const name of Object.keys(PLANT)) {
    for (const type of BAD_TYPES) {
      it(`catches a ${type === undefined ? 'missing' : JSON.stringify(type)} type planted in ${name}`, () => {
        const copy = JSON.parse(JSON.stringify(CONTRACT));
        const planted: Record<string, unknown> = { properties: { a: { type: 'string' } } };
        if (type !== undefined) planted.type = type;
        PLANT[name](copy, planted);
        expect(walk(regions(copy)[name], name).bad.length).toBe(1);
        expect(walk(copy, 'contract').bad.length).toBe(1);
      });
    }
  }

  it('accepts a type list that holds "object"', () => {
    expect(walk({ type: ['object', 'null'], properties: { a: {} } }, 'x').bad).toEqual([]);
  });
});
