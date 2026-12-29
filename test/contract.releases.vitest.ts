import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as sdk from '../src/index.ts';

const json = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const contract = json('../json-api/sketch-thru-plan-api.json');
const table = json('../json-api/sketch-thru-plan-releases.json');
const serving = (sdk as any).stpReleaseServing as (name: string) => string | undefined;

const sorted = (names: string[]) => [...names].sort();
const listed = (kind: 'methods' | 'events') => table.releases.flatMap((r: any) => r[kind]);

describe('the release table (STP-2103)', () => {
  it('is for the contract version it sits beside', () => {
    expect(table.contract).toBe(contract.info.version);
  });

  it('lists every contract method and event exactly once', () => {
    expect(sorted(listed('methods'))).toEqual(sorted(contract.methods.map((m: any) => m.name)));
    expect(sorted(listed('events'))).toEqual(sorted(contract['x-stpEvents'].map((e: any) => e.name)));
  });

  it('gives a public source for each release it names, and none for UNKNOWN', () => {
    for (const row of table.releases) {
      if (row.release === 'UNKNOWN') expect(row.source).toBeNull();
      else {
        expect(row.release).toMatch(/^\d+\.\d+(\.\d+)*$/);
        expect(row.source).toMatch(/CHANGELOG/);
      }
    }
    expect(table.releases.map((r: any) => r.release)).toContain('UNKNOWN');
  });

  it('is what stpReleaseServing answers', () => {
    for (const row of table.releases) {
      for (const name of [...row.methods, ...row.events]) {
        expect(serving(name), name).toBe(row.release === 'UNKNOWN' ? undefined : row.release);
      }
    }
  });

  it('answers undefined for a name that is not in the contract, inherited names included', () => {
    expect(serving('NoSuchMethod')).toBeUndefined();
    expect(serving('toString')).toBeUndefined();
  });
});
