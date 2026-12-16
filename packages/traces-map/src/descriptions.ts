import { isArrayLike } from '@mk7s/holochart-core';
import {
  accessibleText,
  countText,
  traceNameText,
  type DescribeContext,
  type TraceA11yParts,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import type { ChoroplethCalc } from './choroplethmap.ts';
import { contributesDensity } from './density-data.ts';
import { eventData, type Calc as DensityCalc } from './densitymap.ts';
import type { MapScatterCalc } from './scattermap.ts';

function table(
  caption: string,
  columns: readonly string[],
  total: number,
  maxRows: number,
  row: (i: number) => string[],
): NonNullable<TraceDescription['table']> {
  return {
    caption,
    columns,
    total,
    row,
    rows: Array.from({ length: Math.min(total, maxRows) }, (_, i) => row(i)),
  };
}

function degrees(value: number | undefined): string {
  return value !== undefined && Number.isFinite(value) ? `${value}°` : '';
}

const scatter = {
  describe({ calc, trace, index, maxRows }: DescribeContext<MapScatterCalc>): TraceDescription {
    const name = traceNameText(trace['name'], index);
    const total = calc.lon.length;
    const text = trace['text'];
    const hasText = typeof text === 'string' || Array.isArray(text);
    const columns = ['Longitude', 'Latitude'];
    if (hasText) columns.push('Text');
    let positioned = 0;
    for (const x of calc.x) if (Number.isFinite(x)) positioned++;
    const missing = total - positioned;
    const kind =
      trace['fill'] === 'toself'
        ? 'map area'
        : String(trace['mode']).includes('lines')
          ? 'map line'
          : 'map scatter';
    let summary = `${kind[0]!.toUpperCase()}${kind.slice(1)} "${name}" has ${countText(positioned, 'positioned point')}.`;
    if (missing) summary += ` Coordinates are missing or invalid for ${countText(missing, 'row')}.`;
    return {
      kind,
      summary,
      table: table(name, columns, total, maxRows, (i) => {
        const cells = [degrees(calc.lon[i]), degrees(calc.lat[i])];
        if (hasText) cells.push(accessibleText(Array.isArray(text) ? text[i] : text));
        return cells;
      }),
    };
  },
};

const choropleth = {
  describe({ calc, trace, index, maxRows }: DescribeContext<ChoroplethCalc>): TraceDescription {
    const name = traceNameText(trace['name'], index);
    const locations = trace['locations'];
    const values = trace['z'];
    const locationsArray = isArrayLike(locations) ? locations : [];
    const valuesArray = isArrayLike(values) ? values : [];
    const total = locationsArray.length;
    const drawn = calc.regions.length;
    let summary = `Choropleth map "${name}" shows ${countText(drawn, 'region')}.`;
    if (drawn > 0)
      summary +=
        calc.lo === calc.hi
          ? ` The value is ${calc.lo}.`
          : ` Values range from ${calc.lo} to ${calc.hi}.`;
    if (drawn < total)
      summary += ` A usable region or value is missing for ${countText(total - drawn, 'location')}.`;
    return {
      kind: 'choropleth map',
      summary,
      table: table(name, ['Location', 'Value'], total, maxRows, (i) => [
        accessibleText(locationsArray[i]),
        accessibleText(valuesArray[i]),
      ]),
    };
  },
};

const density = {
  describe({ calc, trace, index, maxRows }: DescribeContext<DensityCalc>): TraceDescription {
    const name = traceNameText(trace['name'], index);
    const total = calc.x.length;
    const radius = trace['radius'];
    const radii = isArrayLike(radius) ? radius : undefined;
    let contributing = 0;
    for (let i = 0; i < total; i++) if (contributesDensity(calc, i, radii)) contributing++;
    return {
      kind: 'density map',
      summary: `Density map "${name}" uses ${countText(contributing, 'contributing sample')} out of ${countText(total, 'sample')}.`,
      table: table(name, ['Longitude', 'Latitude', 'Weight'], total, maxRows, (i) => {
        const { lon, lat } = eventData(trace, i);
        return [degrees(lon), degrees(lat), String(calc.weight[i]!)];
      }),
    };
  },
};

export const mapDescriptions: TraceA11yParts = {
  scattermap: scatter,
  scattermapbox: scatter,
  choroplethmap: choropleth,
  choroplethmapbox: choropleth,
  densitymap: density,
  densitymapbox: density,
};
