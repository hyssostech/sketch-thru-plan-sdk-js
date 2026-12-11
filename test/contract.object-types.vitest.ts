import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * STP-1473. JSON Schema applies `properties` only to an object, so a schema with properties but no
 * `"type": "object"` accepts any other value - a string included. A tool generator (stp-mcp) that
 * validates arguments against this contract then lets a string through where an object goes, and
 * the engine drops it. Every object-shaped schema node in the contract says it is an object, and only
 * an object: `type` is "object". A missing type, a wrong type and a type list (["object", "null"]
 * included) all fail, the same rule stp-mcp applies to the tools it generates.
 * A node is object-shaped when it uses any keyword JSON Schema applies to objects alone: `properties`,
 * `required` (a list of names; `required: true` on a param descriptor is not one), `additionalProperties`,
 * `patternProperties`, `propertyNames`, `minProperties`, `maxProperties` or `dependentRequired`.
 * The walk covers the components, every method's params and result, and the x-stpEvents payloads.
 */

const CONTRACT = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'json-api', 'sketch-thru-plan-api.json'), 'utf8'),
);

type Walk = { bad: string[]; visited: number };

function saysObject(type: unknown): boolean {
  return type === 'object';
}

const isMap = (v: unknown) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A node that uses a keyword JSON Schema applies to objects only. */
function objectShaped(o: Record<string, unknown>): boolean {
  return (
    isMap(o.properties) ||
    isMap(o.patternProperties) ||
    isMap(o.dependentRequired) ||
    Array.isArray(o.required) ||
    typeof o.additionalProperties === 'boolean' ||
    isMap(o.additionalProperties) ||
    isMap(o.propertyNames) ||
    typeof o.minProperties === 'number' ||
    typeof o.maxProperties === 'number'
  );
}

function walk(node: unknown, where: string, out: Walk = { bad: [], visited: 0 }): Walk {
  if (Array.isArray(node)) node.forEach((n, i) => walk(n, `${where}[${i}]`, out));
  else if (node && typeof node === 'object') {
    out.visited++;
    const o = node as Record<string, unknown>;
    if (objectShaped(o) && !saysObject(o.type)) {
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

  it('types every object-shaped schema node as an object', () => {
    for (const [name, region] of Object.entries(regions(CONTRACT))) {
      expect(walk(region, name).bad, name).toEqual([]);
    }
    expect(walk(CONTRACT, 'contract').bad).toEqual([]);
  });

  // The guard itself: in each region, each object keyword with a missing or wrong type is caught.
  const BAD_TYPES: unknown[] = [undefined, 'string', 'array', ['object', 'null'], ['string', 'null'], 'Object'];
  const SHAPES: Record<string, Record<string, unknown>> = {
    properties: { properties: { a: { type: 'string' } } },
    required: { required: ['a'] },
    'additionalProperties (schema)': { additionalProperties: { type: 'string' } },
    'additionalProperties: false': { additionalProperties: false },
    patternProperties: { patternProperties: { '^a': { type: 'string' } } },
    propertyNames: { propertyNames: { pattern: '^a' } },
    minProperties: { minProperties: 1 },
    maxProperties: { maxProperties: 3 },
    dependentRequired: { dependentRequired: { a: ['b'] } },
  };
  const PLANT: Record<string, (c: any, s: Record<string, unknown>) => void> = {
    components: (c, s) => { c.components.schemas.__planted = s; },
    'methods.params': (c, s) => { c.methods[0].params.push({ name: 'planted', schema: s }); },
    'methods.result': (c, s) => { c.methods.find((m: any) => m.result).result.schema = s; },
    'x-stpEvents': (c, s) => { c['x-stpEvents'][0].params = [{ name: 'planted', schema: s }]; },
  };
  for (const name of Object.keys(PLANT)) {
    for (const [shape, base] of Object.entries(SHAPES)) {
      for (const type of BAD_TYPES) {
        it(`catches ${shape} with a ${type === undefined ? 'missing' : JSON.stringify(type)} type planted in ${name}`, () => {
          const copy = JSON.parse(JSON.stringify(CONTRACT));
          const planted: Record<string, unknown> = structuredClone(base);
          if (type !== undefined) planted.type = type;
          PLANT[name](copy, planted);
          expect(walk(regions(copy)[name], name).bad.length).toBe(1);
          expect(walk(copy, 'contract').bad.length).toBe(1);
        });
      }
    }
  }

  it('does not take a param descriptor\'s required: true for an object keyword', () => {
    expect(walk({ name: 'p', required: true, schema: { type: 'string' } }, 'x').bad).toEqual([]);
  });
});
