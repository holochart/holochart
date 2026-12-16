// Separate process so a stalled browser cannot strand a request or the origin's event loop.
import { createRenderer } from '../../packages/export/src/index.ts';
import { MAX_IMAGE, withAttribution, type RenderJob, type Rendered } from './options.ts';

const renderer = createRenderer({ timeout: 8_000, untrusted: true });
const send = (message: unknown) => process.send!(message as never);
process.on('disconnect', () => {
  void renderer.close().finally(() => process.exit());
});
process.on('message', (job: RenderJob) => {
  void run(job).then(
    (result) => send({ ok: true, result }),
    () => send({ ok: false }),
  );
});

async function run(job: RenderJob): Promise<Rendered> {
  // Fit description layout as well as image layout to the bounded request dimensions.
  const layout = job.figure.layout;
  const figure = {
    ...job.figure,
    layout: {
      ...(layout && typeof layout === 'object' && !Array.isArray(layout) ? layout : {}),
      width: job.options.width,
      height: job.options.height,
    },
  };
  const bytes = await renderer.render(
    job.attribution ? withAttribution(figure) : figure,
    job.options,
  );
  if (!bytes.byteLength || bytes.byteLength > MAX_IMAGE) throw new Error('Invalid output size.');
  if (!job.describe) return { bytes };
  const { label, summary, overview } = await renderer.describe(figure);
  return { bytes, description: [label, summary, overview].filter(Boolean).join(' ').slice(0, 600) };
}
