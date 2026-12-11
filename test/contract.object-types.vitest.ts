import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * STP-1473. JSON Schema applies `properties` only to an object, so a schema with properties but no
 * `"type": "object"` accepts any other value - a string included. A tool generator (stp-mcp) that
 * validates arguments against this contract then lets a string through where an object goes, and
 * the engine drops it. Every schema node in the contract that has properties says it is an object.
 */

const CONTRACT = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'json-api', 'sketch-thru-plan-api.json'), 'utf8'),
);

function untyped(node: unknown, where: string, out: string[]): string[] {
  if (Array.isArray(node)) node.forEach((n, i) => untyped(n, `${where}[${i}]`, out));
  else if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>;
    if (o.properties && typeof o.properties === 'object' && !Array.isArray(o.properties) && o.type === undefined) {
      out.push(where);
    }
    for (const [k, v] of Object.entries(o)) untyped(v, `${where}.${k}`, out);
  }
  return out;
}

describe('contract object types (STP-1473)', () => {
  it('walks the components and the method params', () => {
    expect(Object.keys(CONTRACT.components.schemas).length).toBeGreaterThan(20);
    expect(CONTRACT.methods.length).toBeGreaterThan(50);
  });

  it('types every schema node that has properties as an object', () => {
    expect(untyped(CONTRACT.components, 'components', [])).toEqual([]);
    expect(untyped(CONTRACT.methods, 'methods', [])).toEqual([]);
  });
});
