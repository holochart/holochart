import { readFileSync } from 'node:fs';
import { attr, configSchema } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import { configUsageProblems, hasWitness } from './check.ts';
import { CONFIG_READERS } from './readers.ts';

it('audits every shipped config leaf against its production consumer or compatibility note', () => {
  const root = new URL('../../../../', import.meta.url);
  expect(
    configUsageProblems(configSchema, CONFIG_READERS, (file) =>
      readFileSync(new URL(file, root), 'utf8'),
    ),
  ).toEqual([]);
});
describe('config consumer witnesses', () => {
  const witness = { file: 'consumer.ts', read: 'cfg.edits.position' };
  it('recognizes optional chaining and bracket reads while ignoring comments, declarations, strings and writes', () => {
    expect(hasWitness('const allowed=cfg?.edits?.["position"] === true;', witness)).toBe(true);
    expect(
      hasWitness(
        '// cfg.edits.position\ninterface Config { position:boolean }; const label="cfg.edits.position";',
        witness,
      ),
    ).toBe(false);
    expect(hasWitness('cfg.edits.position=false; delete cfg.edits.position;', witness)).toBe(false);
    expect(hasWitness('const trace=other.edits.position;', witness)).toBe(false);
  });
  it('checks dynamic keys at the implementation and literal call sites', () => {
    expect(hasWitness('return cfg.edits[key];', { ...witness, read: 'cfg.edits[key]' })).toBe(true);
    expect(
      hasWitness('canEdit(ctx,"position");', {
        file: 'consumer.ts',
        call: { name: 'canEdit', argument: 'position' },
      }),
    ).toBe(true);
    expect(
      hasWitness('canEdit(ctx,"text");', {
        file: 'consumer.ts',
        call: { name: 'canEdit', argument: 'position' },
      }),
    ).toBe(false);
  });
  it('does not describe implemented config as having no effect', () => {
    const schema = attr.object({
      active: attr.boolean({ description: 'Compatibility only: accepted and ignored.' }),
    });
    expect(
      configUsageProblems(
        schema,
        { active: [{ file: 'c.ts', read: 'cfg.active' }] },
        () => 'return cfg.active;',
      ),
    ).toEqual([
      'config.active: remove the no-effect compatibility note for its implemented consumer.',
    ]);
    const witness = {
      file: 'c.ts',
      call: { name: 'debugEnabled', expression: 'runtime.figure.config' },
    };
    expect(hasWitness('debugEnabled(runtime.figure.config);', witness)).toBe(true);
    expect(hasWitness('debugEnabled(runtime.layout);', witness)).toBe(false);
  });
  it('rejects a new unread leaf and a deleted consumer instead of accepting a broad allowlist', () => {
    const schema = attr.object({
      active: attr.boolean(),
      dead: attr.boolean(),
      compat: attr.boolean({ description: 'Compatibility only: accepted and ignored.' }),
    });
    const readers = { active: [{ file: 'consumer.ts', read: 'cfg.active' }], obsolete: [witness] };
    expect(configUsageProblems(schema, readers, () => 'return cfg.active;')).toEqual([
      'config.dead: add a consumer witness or describe it as compatibility only with no effect.',
      'config.obsolete: remove the obsolete consumer witness.',
    ]);
    expect(
      configUsageProblems(
        attr.object({ active: attr.boolean() }),
        { active: readers.active },
        () => '// cfg.active',
      ),
    ).toHaveLength(1);
  });
});
