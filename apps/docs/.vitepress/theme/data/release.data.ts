/** What the site describes beyond the published version, for the site-wide notice. */
import { readFileSync } from 'node:fs';
import { defineLoader } from 'vitepress';
import { unpublishedDocs, type UnpublishedDocs } from '../../release-state.ts';

export type ReleaseData = UnpublishedDocs | null;
declare const data: ReleaseData;
export { data };

export default defineLoader({
  watch: ['../../generated/changelog.md'],
  load([file]: string[]): ReleaseData {
    if (!file) throw new Error('The generated changelog is missing. Run `pnpm run gen:changelog`.');
    return unpublishedDocs(readFileSync(file, 'utf8')) ?? null;
  },
});
