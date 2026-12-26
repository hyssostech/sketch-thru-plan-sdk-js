import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * STP-1908. The engine refuses any publish_naming TARGET but global and plan, "both" included
 * (STP-1854). The expected values here are the engine's own: NamingPublishTarget.Parse in
 * hyssostech/STP (SDK/Engine/Utility/Naming/NamingPublish.cs, commit 6a7b79094), not the contract.
 */

const ENGINE_TARGETS = ['global', 'plan'];
const ENGINE_REFUSAL = "TARGET 'x' is not one of global, plan";

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), 'json-api', file), 'utf8');
const METHOD = JSON.parse(read('sketch-thru-plan-api.json')).methods.find(
  (m: any) => m.name === 'PublishNaming',
);
// "both" offered as a naming target, in the phrasings the contract and its README use
const BOTH_AS_TARGET = /\b(or both|for both|target both)\b|"both"|GLOBAL,PLAN/i;

describe('PublishNaming target (STP-1908)', () => {
  it('offers exactly the targets the engine accepts', () => {
    const target = METHOD.params.find((p: any) => p.name === 'target');
    expect(target.schema.enum).toEqual(ENGINE_TARGETS);
  });

  it("documents the engine's refusal of an unknown target", () => {
    const edge = METHOD['x-stpEdgeCases'].find((c: any) => c.when === 'unknown or missing target');
    expect(edge.message).toBe(ENGINE_REFUSAL);
  });

  it('does not mention "both" as a target in the contract', () => {
    expect(JSON.stringify(METHOD)).not.toMatch(BOTH_AS_TARGET);
  });

  it('does not mention "both" as a target in the contract README', () => {
    const lines = read('README.md').split('\n');
    expect(lines.filter((l) => BOTH_AS_TARGET.test(l))).toEqual([]);
  });
});
