import type { CalcTask } from '@mk7s/holochart-runtime/worker';
import { prepareLinkIndexSteps, type LinkIndexInput } from '../graph/link-index-build.ts';

export interface LinkIndexEnvelope {
  readonly source: LinkIndexInput;
  readonly prepared: LinkIndexInput;
}

export const linkIndexTasks: Readonly<Record<string, CalcTask>> = {
  'graph-link-index': {
    run(value) {
      const input = value as LinkIndexInput | LinkIndexEnvelope;
      return prepareLinkIndexSteps('source' in input ? input.source : input);
    },
  },
};
