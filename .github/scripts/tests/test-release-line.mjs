#!/usr/bin/env node
/*
 * STP-2118. Runs the release workflow's own steps, taken from the YAML, with a
 * stand-in for the registry and for gh, and checks what they ask for: an older
 * line's fix never becomes the latest release, and the release body says what
 * changed and which STP it works with. Offline.
 *
 * Run: node .github/scripts/tests/test-release-line.mjs   (from anywhere)
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const tmp = mkdtempSync(join(tmpdir(), 'release-line-'));
let failures = 0;

function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`  ${ok ? 'ok    ' : 'WRONG '} ${label}`);
  if (!ok) console.log(`         expected ${JSON.stringify(expected)}\n         got      ${JSON.stringify(actual)}`);
}

/** The shell of one named step, or '' when the workflow has no such step */
function step(workflow, name) {
  const lines = readFileSync(join(ROOT, '.github/workflows', workflow), 'utf8').split(/\r?\n/);
  const at = lines.findIndex((l) => l.trim() === `- name: ${name}`);
  if (at < 0) return '';
  const run = lines.findIndex((l, i) => i > at && l.trim() === 'run: |');
  const indent = lines[run].search(/\S/);
  const body = [];
  for (let i = run + 1; i < lines.length && (!lines[i].trim() || lines[i].search(/\S/) > indent); i += 1) body.push(lines[i]);
  return body.join('\n');
}

let n = 0;
/** Runs a step in a directory of its own, with the stand-ins first on PATH */
function runStep(script, env, files = {}) {
  const dir = join(tmp, String((n += 1)));
  mkdirSync(join(dir, 'bin'), { recursive: true });
  cpSync(join(ROOT, '.github/scripts'), join(dir, '.github/scripts'), { recursive: true });
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  for (const [name, body] of Object.entries(STANDINS)) {
    writeFileSync(join(dir, 'bin', name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 });
  }
  const r = spawnSync('bash', ['-c', script], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, ...env, PATH: join(dir, 'bin') + delimiter + process.env.PATH, GITHUB_OUTPUT: join(dir, 'out'), RUNNER_TEMP: dir },
  });
  const read = (p) => (existsSync(join(dir, p)) ? readFileSync(join(dir, p), 'utf8') : '');
  return { code: r.status, out: read('out'), gh: read('gh.log'), body: read('release-body.md'), text: r.stdout + r.stderr };
}

const SUMMARY = 'release/ci-summary.md';

const STANDINS = {
  gh: 'echo "$*" >>gh.log',
  // `npm view <package> versions --json` answers $PUBLISHED; `npm pack` packs a built file.
  npm: `case "$1" in
  view) [ -n "$PUBLISHED" ] || exit 1; echo "$PUBLISHED" ;;
  pack) mkdir -p package/dist && touch package/dist/a.js && tar -czf sdk.tgz package && echo sdk.tgz ;;
esac`,
};
const LINE = { 'json-api/sketch-thru-plan-releases.json': '{"releases":[{"release":"5.12.2"},{"release":"5.12.1"}]}' };

console.log('npm dist-tag');
const pack = step('publish-sdk.yml', 'Pack the tarball and derive the dist-tag');
const distTag = (version, published) => {
  const r = runStep(pack, { PUBLISHED: published }, { ...LINE, 'package.json': JSON.stringify({ name: 'x', version }) });
  return r.code === 0 ? /dist_tag=(.*)/.exec(r.out)?.[1] : 'stopped';
};
check('a new highest version is latest', distTag('0.8.0', '["0.6.16","0.7.0"]'), 'latest');
check('0.7.1 after 0.8.0 takes the tag of its STP line', distTag('0.7.1', '["0.6.16","0.7.0","0.8.0"]'), 'stp-5.12');
check('0.7.10 after 0.7.9 is latest: numbers, not text', distTag('0.7.10', '["0.7.9"]'), 'latest');
check('a higher release candidate does not count', distTag('0.7.1', '["0.7.0","0.8.0-rc.1"]'), 'latest');
check('one published version, which npm answers as a string', distTag('0.7.1', '"0.8.0"'), 'stp-5.12');
check('a release candidate keeps its own tag', distTag('0.9.0-rc.1', '["0.8.0"]'), 'rc');
check('no answer from the registry stops the publish', distTag('0.7.1', ''), 'stopped');
check('an empty answer stops the publish', distTag('0.7.1', '[]'), 'stopped');

const REGISTRY = (version, versions) => ({ VERSION: version, PUBLISHED: JSON.stringify(versions) });

console.log('GitHub "Latest" release');
const promote = step('release.yml', 'Promote the draft to a published release');
const promoted = (version, versions) => {
  const r = runStep(promote, { TAG: 'the-tag', ...REGISTRY(version, versions) });
  return r.code === 0 ? r.gh.split('\n')[0] : 'stopped';
};
check('a new highest version', promoted('0.8.0', ['0.7.0']), 'release edit the-tag --draft=false');
check('0.7.1 after 0.8.0', promoted('0.7.1', ['0.7.0', '0.8.0']), 'release edit the-tag --draft=false --latest=false');
check('a release candidate', promoted('0.9.0-rc.1', ['0.8.0']), 'release edit the-tag --draft=false');
check('no answer from the registry leaves the draft a draft', promoted('0.7.1', []), 'stopped');

console.log('release body');
const DOCS = {
  'CHANGELOG.md': '# Log\n## Version 0.7.1 - a fix\n- fixed\n\n## 0.7.0\n- phases\n### Detail\n- more\n\n## 0.6.0\n- old\n',
  'README.md': '| SDK version | STP |\n|---|---|\n| 0.7.1 | 5.12.2 |\n| 0.7.0 | 5.12.1 |\n\ntext\n',
  [SUMMARY]: '# Evidence\n',
};
const compose = step('release.yml', 'Write the release body');
const body = (version, docs = DOCS) => {
  const r = runStep(compose, { VERSION: version }, docs);
  return r.code === 0 ? r.body : 'stopped';
};
const expected = (section, row) =>
  `${section}\n\n## Works with STP\n\n| SDK version | STP |\n|---|---|\n${row}\n\n---\n\n# Evidence\n`;
check('the top version', body('0.7.1'), expected('## Version 0.7.1 - a fix\n- fixed', '| 0.7.1 | 5.12.2 |'));
check('an older version', body('0.7.0'), expected('## 0.7.0\n- phases\n### Detail\n- more', '| 0.7.0 | 5.12.1 |'));
check('a release candidate reads its version', body('0.7.0-rc.1'), body('0.7.0'));
check('no CHANGELOG section', body('0.7.2'), 'stopped');
check('no README row', body('0.6.0'), 'stopped');
const create = step('release.yml', 'Create the GitHub Release as a draft');
check('the release is created with that body', /--notes-file (\S+)/.exec(create)?.[1], 'release-body.md');

rmSync(tmp, { recursive: true, force: true });
if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nPASS');
