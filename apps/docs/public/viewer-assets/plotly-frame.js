/* global Plotly */
// Standalone script in the opaque Plotly preview. The chart arrives through a private port.
(() => {
  function receive(event) {
    const port = event.ports[0];
    if (event.source !== window.parent || !port || event.data?.kind !== 'holochart:plotly') return;
    window.removeEventListener('message', receive);
    void draw(event.data.figure, port);
  }

  async function draw(figure, port) {
    try {
      const { data, layout, frames, config } = JSON.parse(figure);
      await Plotly.newPlot(document.querySelector('#plot'), {
        data,
        layout,
        frames,
        config: {
          ...config,
          responsive: true,
          showLink: false,
          showEditInChartStudio: false,
        },
      });
      port.postMessage({ kind: 'ready' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Plotly could not draw the figure.';
      port.postMessage({ kind: 'error', message });
    } finally {
      port.close();
    }
  }

  window.addEventListener('message', receive);
  // Figure text may contain links. Keep interactions inside the comparison frame.
  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a')) event.preventDefault();
  });
})();
