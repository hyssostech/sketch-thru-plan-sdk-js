import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

const text = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const json = (path: string) => JSON.parse(text(path));
const { version } = json('../package.json');

/** The cells of the first data row of the README table headed "SDK version" */
function newestReadmeRow(): string[] {
  const lines = text('../README.md').split(/\r?\n/);
  const header = lines.findIndex((l) => /^\|\s*SDK version\s*\|/.test(l));
  return header < 0 ? [] : lines[header + 2].split('|').slice(1, -1).map((c) => c.trim());
}

/** STP-2103: the package says which STP releases it works with, and its documents agree */
describe('the version documents agree', () => {
  it('README names this version, its contract, the newest STP surface, the STP floor and the branch', () => {
    const contract = json('../json-api/sketch-thru-plan-api.json').info.version;
    const newest = json('../json-api/sketch-thru-plan-releases.json').releases[0].release;
    const floor = /STP\) Engine \(v([\d.]+)\+\)/.exec(text('../README.md'))?.[1];
    const branch = `\`release/${newest.split('.').slice(0, 2).join('.')}\``;
    expect(newestReadmeRow()).toEqual([version, contract, newest, floor, branch]);
  });

  it('the newest CHANGELOG version is this one, with nothing left under Unreleased', () => {
    const headings = text('../CHANGELOG.md').match(/^## .*$/gm) ?? [];
    expect(headings[0]).toMatch(new RegExp(`^## Version ${version.replace(/\./g, '\\.')}\\b`));
  });

  it('the lockfile carries the same version', () => {
    const lock = json('../package-lock.json');
    expect([lock.version, lock.packages[''].version]).toEqual([version, version]);
  });

  it('every plugin accepts this SDK version as its peer, so npm installs the two together', () => {
    const [major, minor] = version.split('.');
    const root = new URL('../plugins/', import.meta.url);
    const manifests = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .map((p) => p.replace(/\\/g, '/'))
      .filter((p) => /^[^/]+\/[^/]+\/package\.json$/.test(p));
    expect(manifests).toHaveLength(8);
    const refusing = manifests
      .map((p) => json(`../plugins/${p}`))
      .filter((p) => !p.peerDependencies['sketch-thru-plan-sdk'].split(' || ').includes(`^${major}.${minor}.0`))
      .map((p) => p.name);
    expect(refusing).toEqual([]);
  });
});
