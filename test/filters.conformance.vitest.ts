import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  StpFilter,
  StpFilterException,
  StpFilterFile,
  StpFilterFileException,
  StpFilterPart,
  StpSavedFilter
} from '../src/filters';
import { partFields } from '../src/filters/stpfilterpart';

/**
 * STP-1821 D: the port of STP's filters and saved views answers what the C# answers. Both fixtures are the output of the
 * generator in the STP repo (SDK/Tests/StpFilterJsContractTests.cs); no expected value here is typed by hand.
 *  - stp-filter-conformance.json: the C# of the landing branch.
 *  - stp-filter-conformance.slice9.json: the same generator run at STP 84e31bf61 (filters slice 9, STP-1943), whose reader
 *    knows entry version 4 (dim). Delete it once the first file is generated with slice 9 in: it then holds the same rows.
 */

type FilterRow = {
  name: string; json: string; isoText?: boolean; refused?: string;
  written?: string; errors?: string[]; planIds?: string[];
};
type View = {
  id: string; name: string; description: string | null; filter: string | null; restDimmed: boolean;
  parts: { fields: string; restDimmed: boolean; dimmedChips: string[] }[]; written: string;
};
type FileRow = {
  name: string; text: string; isoText?: boolean; refused?: string;
  filters?: View[]; skipped?: { index: number; name: string | null; reason: string }[];
};
type EntryRow = { name: string; entry: string | null; id: string | null; viewName: string | null; view: View | null };
type WriteRow = {
  name: string; id: string | null; viewName: string | null; filter: string | null; parts: string[];
  written?: string; refused?: string;
};
type Fixture = { newestEntryVersion: number; filters: FilterRow[]; files: FileRow[]; entries: EntryRow[]; writes: WriteRow[] };

const FOLDER = path.join(process.cwd(), 'test', 'fixtures');
const FILES = fs.readdirSync(FOLDER).filter((f) => /^stp-filter-conformance.*\.json$/.test(f));
const load = (file: string): Fixture => JSON.parse(fs.readFileSync(path.join(FOLDER, file), 'utf8'));

// The same JSON, keys in the same order; 1.0 and 1 are one number.
const canon = (json: string): string => JSON.stringify(JSON.parse(json));

// A text ending in "..." is .NET's or Json.NET's after STP's own words: only those are compared.
const says = (actual: string, expected: string): void => {
  if (expected.endsWith('...')) expect(actual.startsWith(expected.slice(0, -3)), `${actual} / ${expected}`).toBe(true);
  else expect(actual).toBe(expected);
};

const refusal = (run: () => unknown, type: new (message: string) => Error): string => {
  try {
    run();
  } catch (e) {
    expect(e).toBeInstanceOf(type);
    return (e as Error).message;
  }
  throw new Error('it was not refused');
};

const modelOf = (view: StpSavedFilter) => ({
  id: view.id,
  name: view.name,
  description: view.description,
  filter: view.filter ? view.filter.toJson() : null,
  restDimmed: view.filterRestDimmed,
  parts: view.parts.map((p) => ({
    fields: JSON.stringify(partFields(p)),
    restDimmed: p.restDimmed,
    dimmedChips: [...p.dimmedChips]
  }))
});

const expectedModel = (view: View) => ({
  id: view.id,
  name: view.name,
  description: view.description,
  filter: view.filter === null ? null : canon(view.filter),
  restDimmed: view.restDimmed,
  parts: view.parts.map((p) => ({ ...p, fields: canon(p.fields) }))
});

const isDimmed = (view: View): boolean => view.restDimmed || view.parts.some((p) => p.restDimmed || p.dimmedChips.length > 0);

const checkView = (actual: StpSavedFilter, expected: View): void => {
  expect(modelOf(actual)).toEqual(expectedModel(expected));
  // The writer of a dimmed view waits for the designer's answer (STP-1821 Q3): until then it refuses, never drops the dim.
  if (isDimmed(expected)) expect(() => StpFilterFile.writeOne(actual)).toThrow(StpFilterException);
  else expect(canon(StpFilterFile.writeOne(actual))).toBe(canon(expected.written));
};

for (const file of FILES) {
  const fixture = load(file);

  describe(`${file}: filters`, () => {
    it.each(fixture.filters)('$name', (row) => {
      if (row.refused !== undefined) {
        says(refusal(() => StpFilter.parse(row.json), StpFilterException), row.refused);
        return;
      }
      const filter = StpFilter.parse(row.json);
      expect(filter.validate()).toEqual(row.errors);
      expect(filter.planIds()).toEqual(row.planIds);
      // Json.NET rewrites ISO text as a date in another form; this reader keeps the text as it was written.
      expect(filter.toJson()).toBe(canon(row.isoText ? row.json : row.written!));
    });
  });

  describe(`${file}: files`, () => {
    it.each(fixture.files)('$name', (row) => {
      if (row.refused !== undefined) {
        says(refusal(() => StpFilterFile.read(row.text), StpFilterFileException), row.refused);
        return;
      }
      const read = StpFilterFile.read(row.text);
      expect(read.skipped.map((s) => [s.index, s.name])).toEqual(row.skipped!.map((s) => [s.index, s.name]));
      read.skipped.forEach((s, i) => says(s.reason, row.skipped![i].reason));
      expect(read.filters.length).toBe(row.filters!.length);
      if (row.isoText) expect(read.filters.map((f) => f.name)).toEqual([JSON.parse(row.text).name]);
      else read.filters.forEach((f, i) => checkView(f, row.filters![i]));
    });
  });

  describe(`${file}: one stored entry`, () => {
    it.each(fixture.entries)('$name', (row) => {
      const view = StpFilterFile.readEntry(row.entry, row.id, row.viewName);
      if (row.view === null) expect(view).toBeNull();
      else checkView(view!, row.view);
    });
  });

  describe(`${file}: written`, () => {
    it.each(fixture.writes)('$name', (row) => {
      const view = new StpSavedFilter(
        row.id, row.viewName, null, row.filter === null ? null : StpFilter.parse(row.filter),
        row.parts.map((p) => StpFilterPart.parse(p))
      );
      if (row.refused !== undefined) says(refusal(() => StpFilterFile.write([view]), StpFilterException), row.refused);
      else expect(canon(StpFilterFile.write([view]))).toBe(canon(row.written!));
    });
  });
}

describe('the entry versions this reader knows', () => {
  it('are at least those of the C# it is checked against', () => {
    expect(FILES).toContain('stp-filter-conformance.json');
    for (const file of FILES)
      expect(StpFilterFile.newestEntryVersion).toBeGreaterThanOrEqual(load(file).newestEntryVersion);
  });
});
