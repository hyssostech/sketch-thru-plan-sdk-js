#!/usr/bin/env node
/*
 * STP-2118. Prints "true" when no higher stable version is on the registry,
 * "false" when there is one. A fix on an older release line (0.7.1 after 0.8.0)
 * must not become `latest` on npm or the "Latest" release on GitHub.
 *
 * Usage: node is-newest-stable.mjs <stable version> <versions.json>
 * versions.json is what the registry answered: an array of versions, one
 * version as a string (npm, when there is only one), or {"versions": [...]}
 * (NuGet). An answer without versions is an error, never "true".
 */
import { readFileSync } from 'node:fs';

const [, , version, file] = process.argv;
const parse = (v) => /^\d+\.\d+\.\d+$/.test(v) && v.split('.').map(Number);
const mine = parse(version ?? '');
if (!mine || !file) {
  console.error('::error::usage: is-newest-stable.mjs <stable version, x.y.z> <versions.json>');
  process.exit(2);
}
const answer = JSON.parse(readFileSync(file, 'utf8'));
const published = typeof answer === 'string' ? [answer] : (answer?.versions ?? answer);
if (!Array.isArray(published) || published.length === 0) {
  console.error(`::error::${file} lists no published version, so nothing can be compared with ${version}`);
  process.exit(1);
}
const higher = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
console.log(!published.some((v) => parse(v) && higher(parse(v), mine) > 0));
