/** Accessible feedback for the opt-in clipboard and plotted-data buttons. */
export function watchPlotExport(bar: HTMLElement, work: Promise<unknown>, copied: boolean): void {
  const status =
    bar.querySelector<HTMLOutputElement>('output.hc-modebar-status') ??
    bar.appendChild(bar.ownerDocument.createElement('output'));
  status.className = 'hc-modebar-status';
  status.style.cssText =
    'position:absolute;inset:100% 0 auto auto;width:max-content;max-width:240px;padding:6px;background:white;color:#222;font:12px sans-serif;pointer-events:none';
  status.textContent = copied ? 'Copying chart image…' : 'Preparing CSV…';
  void work.then(
    () => {
      status.textContent = copied ? 'Chart image copied.' : 'CSV downloaded.';
    },
    () => {
      status.textContent = copied
        ? 'Could not copy the image. Download it instead.'
        : 'Could not download the plotted data.';
    },
  );
}
