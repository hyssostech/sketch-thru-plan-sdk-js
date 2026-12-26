import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import * as sdk from '../src/index';
import { sha256Hex } from '../src/filters/values';

/**
 * STP-1821 D: what the conformance fixture cannot show - the parts of the filter model only JavaScript has.
 */
const { StpFilter, StpFilterException, StpFilterFile, StpFilterPart, StpSavedFilter } = sdk;
const friend = { op: 'eq', attr: 'affiliation', value: 'friend' };

describe('the filter model (STP-1821)', () => {
  it('digests as node does, at every length around a block', () => {
    for (const n of [0, 1, 54, 55, 56, 63, 64, 65, 119, 120, 128, 1000]) {
      const text = 'é'.repeat(n % 7) + 'x'.repeat(n);
      expect(sha256Hex(text), String(n)).toBe(createHash('sha256').update(text, 'utf8').digest('hex'));
    }
  });

  it('is made from plain objects, written, and read back', () => {
    const view = new StpSavedFilter('a1', 'My view', 'What it is for', StpFilter.from(friend), [
      StpFilterPart.from({ kind: 'slots', from: 0, to: 10 })
    ]);
    const read = StpFilterFile.read(StpFilterFile.write([view, view.with('b2', 'Copy')]));

    expect(read.skipped).toEqual([]);
    expect(read.filters.map((f) => [f.id, f.name, f.description, f.filter?.toObject(), f.parts[0].to])).toEqual([
      ['a1', 'My view', 'What it is for', friend, 10],
      ['b2', 'Copy', 'What it is for', friend, 10]
    ]);
  });

  it('refuses a view of nothing', () => {
    expect(() => new StpSavedFilter('a1', 'Empty', null, null)).toThrow(StpFilterException);
  });

  it('skips only the entry whose field is an object where text belongs', () => {
    const entry = (id: string, filter: object) => ({ v: 2, id, name: id, filter });
    const read = StpFilterFile.read(JSON.stringify({
      format: 'stp-filters', v: 2, filters: [entry('bad', { op: {} }), entry('odd', { ...friend, op: 'subtree', poid: 'x', includeRoot: 'maybe' }), entry('good', friend)]
    }));

    expect(read.filters.map((f) => f.id)).toEqual(['good']);
    expect(read.skipped.map((s) => s.name)).toEqual(['bad', 'odd']);
  });

  it('refuses a part that is not JSON', () => {
    expect(() => StpFilterPart.parse('{')).toThrow(/^a filter part is not JSON: /);
  });

  it('says which views never leave their plan', () => {
    expect(StpFilterPart.from({ kind: 'tasks', items: [{ id: 't1' }] }).holdsPlanIds).toBe(true);
    expect(StpFilterPart.from({ kind: 'slots', from: 0, to: 1 }).holdsPlanIds).toBe(false);
  });

  it('gives a client the attributes and slots to offer', () => {
    expect(sdk.STP_FILTER_ATTRIBUTES.find((a) => a.name === 'echelon')?.ordered).toBe(true);
    expect(sdk.STP_FILTER_SLOTS.map((s) => s.name)).toContain('selected_unit');
  });
});
