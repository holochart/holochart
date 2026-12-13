/* The frame is a classic script in an opaque sandbox. Only its private message port can render. */
(() => {
  function preventNavigation(event) {
    if (event.target instanceof Element && event.target.closest('a')) event.preventDefault();
  }
  document.addEventListener('click', preventNavigation, true);
  document.addEventListener('auxclick', preventNavigation, true);

  async function start(event) {
    if (
      event.source !== window.parent ||
      event.data?.kind !== 'holochart:viewer' ||
      !event.ports[0]
    )
      return;
    window.removeEventListener('message', start);
    const port = event.ports[0];
    const { figure, frame } = event.data;
    const hc = window.Holochart;
    if (!hc) {
      port.postMessage({ kind: 'error', message: 'The chart runtime is unavailable.' });
      return;
    }
    try {
      // Typeset in the quarantined frame so the script policy need not allow blob: imports.
      hc.render.configureText({ useWorker: false });
      const chart = hc.createChart(document.getElementById('plot'), figure, {
        initialFrame: frame,
      });
      // Attach the port before awaiting the first draw, so early host changes are not lost.
      port.onmessage = async ({ data, ports }) => {
        if (data?.kind === 'theme') {
          try {
            await chart.relayout({ template: data.template });
          } catch {
            // Keep a usable chart if a presentation update fails.
          }
          return;
        }
        const preset = data?.preset;
        const look =
          preset === 'slide-16:9' || preset === 'slide-4:3'
            ? { preset, projection: data.projection === 'large' ? 'large' : 'standard' }
            : {};
        if (data?.kind === 'slide-image' && ports[0]) {
          const reply = ports[0];
          const { format, width, height, scale } = data;
          try {
            if (
              (format !== 'png' && format !== 'svg') ||
              (!look.preset && (width !== 1920 || height !== 1080)) ||
              scale !== (format === 'png' ? 2 : 1)
            )
              throw new Error('Invalid slide export dimensions');
            await chart.ready;
            const size = look.preset ? {} : { width, height };
            reply.postMessage({ image: await chart.toImage({ ...size, ...look, format, scale }) });
          } catch {
            reply.postMessage({ error: true });
          } finally {
            reply.close();
          }
          return;
        }
        await chart.ready;
        if (
          data?.kind !== 'download' ||
          (data.format !== 'png' && data.format !== 'svg' && data.format !== 'pptx')
        )
          return;
        const { format } = data;
        try {
          const size =
            look.preset || format === 'pptx'
              ? {}
              : {
                  width: Math.min(chart.element.clientWidth, 1800),
                  height: Math.min(chart.element.clientHeight, 1200),
                };
          const image = await chart.toImage({
            ...size,
            ...look,
            format,
            ...(format === 'pptx' && typeof data.publishedUrl === 'string'
              ? { shareUrls: [data.publishedUrl] }
              : {}),
          });
          port.postMessage({ kind: 'image', format, image });
        } catch {
          port.postMessage({
            kind: 'download-error',
            format,
            message: `Could not export the chart as ${format.toUpperCase()}.`,
          });
        }
      };
      await chart.ready;
      const description = await chart.describe();
      const { label, summary, axes, overview } = description ?? {};
      const registered = (trace) => Boolean(hc.registry.getTrace(trace?.type ?? 'scatter'));
      const canEmbed =
        figure.data.every(registered) &&
        (!Array.isArray(figure.frames) ||
          figure.frames.every(
            (frame) => !Array.isArray(frame?.data) || frame.data.every(registered),
          ));
      port.postMessage({
        kind: 'ready',
        description: { label, summary, axes, overview },
        canEmbed,
      });
    } catch {
      port.postMessage({
        kind: 'error',
        message:
          'This chart could not be drawn here. Check that WebGL2 is available and the trace types are supported.',
      });
    }
  }
  window.addEventListener('message', start);
})();
