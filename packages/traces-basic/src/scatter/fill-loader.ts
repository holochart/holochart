type FillCode = typeof import('./fill-trace.ts');
let code: FillCode | undefined;
let loading: Promise<void> | undefined;

export function scatterFill(): FillCode | undefined {
  return code;
}

export function loadScatterFill(): Promise<void> | undefined {
  if (code) return;
  loading ??= import('./fill-trace.ts').then(
    (mod) => {
      code = mod;
    },
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  );
  return loading;
}
