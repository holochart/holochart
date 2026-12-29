/**
 * File formats a dataset can be loaded from.
 *
 * @example
 * ```ts
 * import type { DatasetFormat } from '@mk7s/holochart';
 *
 * const format: DatasetFormat = 'parquet';
 * ```
 */
export type DatasetFormat = 'csv' | 'tsv' | 'json' | 'arrow' | 'parquet';

/**
 * A dataset the chart loads from a URL when it draws, in place of the columns themselves.
 *
 * @example
 * ```ts
 * import { createChart, type DatasetSource } from '@mk7s/holochart';
 *
 * const sales: DatasetSource = { url: 'https://example.com/sales.csv' };
 * createChart('chart', {
 *   datasets: { sales },
 *   data: [{ type: 'bar', dataset: 'sales', x: '@month', y: '@revenue' }],
 * });
 * ```
 */
export interface DatasetSource {
  /**
   * Where the file is. A relative URL starts at the page. The server must allow the page to read
   * it (CORS), and with `config.untrusted` its origin must be in `config.allowedOrigins`.
   */
  readonly url: string;
  /** The file's format. Default: from the URL's extension, else the response's content type. */
  readonly format?: DatasetFormat;
}
