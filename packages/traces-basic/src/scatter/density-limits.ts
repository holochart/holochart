/** Above this many packed xy pairs (128 MiB), aggregated scatter uses bounded GPU buffers. */
export const DENSITY_PAGE_THRESHOLD = 16 * 1024 * 1024;
