#!/usr/bin/env node
/*
 * STP-2118. Prints the body of the GitHub release: the version's CHANGELOG
 * section and its row of the README table of STP releases, then the CI summary.
 * A version missing from either document is an error: the release would not say
 * what it is or which STP it works with.
 *
 * Usage: node release-notes.mjs <version> <ci-summary.md>   (from the repo root)
 */
import { readFileSync } from 'node:fs';

const [, , version, summary] = process.argv;
const lines = (path) => readFileSync(path, 'utf8').split(/\r?\n/);
const die = (message) => {
  console.error(`::error::${message}`);
  process.exit(1);
};
// The notes of 0.7.0-rc.1 are the section and the row of 0.7.0.
const names = [version, version.split(/[-+]/)[0]];

const changelog = lines('CHANGELOG.md');
const start = changelog.findIndex((l) => names.includes(/^## (?:Version )?(\S+)/.exec(l)?.[1]));
if (start < 0) die(`CHANGELOG.md has no section for ${version}`);
const next = changelog.findIndex((l, i) => i > start && /^## /.test(l));
const section = changelog.slice(start, next < 0 ? undefined : next);

const readme = lines('README.md');
const header = readme.findIndex((l) => /^\|\s*SDK version\s*\|/.test(l));
if (header < 0) die('README.md has no table headed "SDK version"');
let row;
for (let i = header + 2; readme[i]?.startsWith('|'); i += 1) {
  if (names.includes(readme[i].split('|')[1].trim())) row ??= readme[i];
}
if (!row) die(`README.md names no STP releases for ${version}`);

console.log(
  [
    section.join('\n').trim(), '',
    '## Works with STP', '', readme[header], readme[header + 1], row, '',
    '---', '', readFileSync(summary, 'utf8').trim(),
  ].join('\n')
);
