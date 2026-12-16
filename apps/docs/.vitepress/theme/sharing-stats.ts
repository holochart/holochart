import { withBase } from 'vitepress';

/** Opt-in only, with no chart, ID, body, cookies or referrer. */
export function countPrivateLink() {
  void fetch(withBase('/api/sharing-stats/events/link-made'), {
    method: 'POST',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  }).catch(() => undefined);
}
