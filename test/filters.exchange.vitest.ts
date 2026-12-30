import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { StpFilterFile } from '../src/filters';

/**
 * STP-2103: a filter file written by one SDK reads the same in the other. Each SDK wrote every view the
 * shared fixture holds; both files are in both repos (sdk-net: tests/StpSDK.Tests/TestData/Filters,
 * checked by StpFilterExchangeTests). To record this SDK's file again, run this test with
 * STP_RECORD_FILTERS set to the path to write, and copy it to both repos.
 */

const JS = 'stp-filters-written-by-js.json';
const NET = 'stp-filters-written-by-net.json';

const fixture = (file: string): string =>
  fs.readFileSync(path.join(process.cwd(), 'test', 'fixtures', file), 'utf8');

// Every view of the fixture's files that reads, under an id and name of its own.
const writtenNow = (): string => {
  const rows: { text: string; refused?: string }[] = JSON.parse(fixture('stp-filter-conformance.json')).files;
  return StpFilterFile.write(
    rows
      .filter((row) => row.refused === undefined)
      .flatMap((row) => StpFilterFile.read(row.text).filters)
      .map((view, i) => view.with(`v${i}`, `View ${i}`))
  );
};

describe('filter files between the two SDKs', () => {
  it('writes the recorded file', () => {
    const written = writtenNow();
    if (process.env.STP_RECORD_FILTERS) fs.writeFileSync(process.env.STP_RECORD_FILTERS, `${written}\n`);
    expect(JSON.parse(written)).toEqual(JSON.parse(fixture(JS)));
  });

  it.each([JS, NET])('reads all of %s and writes it back the same', (file) => {
    const text = fixture(file);
    const read = StpFilterFile.read(text);
    expect(read.skipped).toEqual([]);
    expect(read.filters).toHaveLength(55);
    expect(JSON.stringify(JSON.parse(StpFilterFile.write(read.filters)))).toBe(JSON.stringify(JSON.parse(text)));
  });

  it('holds the same views in both files', () => {
    expect(JSON.stringify(JSON.parse(fixture(NET)))).toBe(JSON.stringify(JSON.parse(fixture(JS))));
  });

  // The same row is in sdk-net. A later writer that needs such a key kept raises the entry's version.
  it('reads past a key this version does not know, and does not write it back', () => {
    const filter = { op: 'eq', attr: 'affiliation', value: 'friend' };
    const known = { v: 2, id: 'a1', name: 'View', filter };
    const newer = { v: 2, id: 'a1', name: 'View', later: 1, filter: { ...filter, later: 1 } };
    const file = (entry: object): string => JSON.stringify({ format: 'stp-filters', v: 2, later: 1, filters: [entry] });

    const read = StpFilterFile.read(file(newer));
    expect(read.skipped).toEqual([]);
    expect(JSON.parse(StpFilterFile.writeOne(read.filters[0]))).toEqual(known);

    // The same key under a version this SDK does not know: skipped and said, so nothing is lost by a rewrite.
    const raised = StpFilterFile.read(file({ ...newer, v: 99 }));
    expect(raised.filters).toEqual([]);
    expect(raised.skipped).toHaveLength(1);
  });

  // The README says what an app must know about a filter from another version, and about the texts.
  it.each(['only what that SDK version knows', 'raised entry version', 'do not compare these texts'])(
    'has a README that says "%s"',
    (words) => {
      const readme = fs.readFileSync(path.join(process.cwd(), 'README.md'), 'utf8').replace(/\s+/g, ' ');
      expect(readme.includes(words), `README.md says "${words}"`).toBe(true);
    }
  );
});
