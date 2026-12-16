const HTML_LIMIT = 2 * 1024 * 1024;

function quote(cell: string): string {
  return /[\t"\r\n]/.test(cell) ? '"' + cell.replaceAll('"', '""') + '"' : cell;
}

/** Extract clipboard cells without inserting the clipboard HTML into the active page. */
export function pastedTable(text: string, html: string, doc: Document): string {
  if (html && html.length <= HTML_LIMIT) {
    const inert = doc.createElement('template');
    inert.innerHTML = html;
    const table = inert.content.querySelector('table');
    if (table) {
      const rows = Array.from(table.rows).filter((row) => row.closest('table') === table);
      if (rows.length)
        return rows
          .map((row) =>
            Array.from(row.cells)
              .flatMap((cell) => [
                quote(cell.textContent ?? ''),
                ...Array.from({ length: Math.min(128, cell.colSpan) - 1 }, () => ''),
              ])
              .join('\t'),
          )
          .join('\n');
    }
  }
  return text;
}
