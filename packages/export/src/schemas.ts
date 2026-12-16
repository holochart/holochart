/**
 * The figure JSON Schemas (backlogv3 V3-AG2) for every registered trace type, built in process
 * from the attribute schema, so they always match the installed packages. The same files are
 * published at `https://mk7s.dev/holochart/schema/v1/`.
 */
import { createRequire } from 'node:module';
import { plotSchema } from '@mk7s/holochart-core';
import { loadRegistry } from './agent.ts';
import coreProfile from './core-profile.json' with { type: 'json' };
import { figureJsonSchemas, type CoreProfile, type JsonSchema } from './json-schema.ts';

export type { JsonSchema } from './json-schema.ts';

/** Where the published schemas live; `$id`s point there. */
export const SCHEMA_BASE_URL = 'https://mk7s.dev/holochart/schema/v1/';

let files: Promise<Record<string, JsonSchema>> | undefined;

/** Every schema file, by its path under {@link SCHEMA_BASE_URL}. Built once. */
export function figureSchemas(): Promise<Record<string, JsonSchema>> {
  return (files ??= (async () => {
    const { registry } = await loadRegistry();
    const { version } = createRequire(import.meta.url)('@mk7s/holochart/package.json') as {
      version: string;
    };
    return figureJsonSchemas(plotSchema(registry), {
      baseUrl: SCHEMA_BASE_URL,
      version,
      coreProfile: coreProfile as unknown as CoreProfile,
    });
  })());
}

/**
 * One schema: a trace type (`'scatter'`), `'layout'`, `'config'` or `'figure'`. The `core` profile
 * (default) keeps the attributes the gallery uses, small enough for a tool's input schema; `full`
 * has every attribute. Undefined for an unknown name.
 */
export async function figureSchema(
  name: string,
  profile: 'core' | 'full' = 'core',
): Promise<JsonSchema | undefined> {
  const all = await figureSchemas();
  const core = profile === 'core' ? '.core' : '';
  if (name === 'figure' || name === 'config') return all[`${name}.schema.json`];
  if (name === 'layout') return all[`layout${core}.schema.json`];
  return all[`traces/${name}${core}.schema.json`] ?? all[`traces/${name}.schema.json`];
}
