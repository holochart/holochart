type SelectionView = typeof import('./view.ts');

let supplied: SelectionView | undefined;

/** Hosts can inline the classic selection view to keep editing available offline. @internal */
export function provideSelectionView(module: unknown): void {
  if (module && typeof (module as Partial<SelectionView>).SelectionsView === 'function') {
    supplied = module as SelectionView;
  }
}

export async function loadSelectionView(): Promise<SelectionView> {
  return supplied ?? import('./view.ts');
}
