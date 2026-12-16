import type { EvalTask } from './tasks.ts';

const counters = {
  name: 'aisle_counters',
  columns: {
    aisle: [1, 2, 3, 1, 2, 3],
    bay: [1, 1, 1, 2, 2, 2],
    pallets: [18, 31, 12, 24, 43, 17],
  },
};

const wind = {
  name: 'wind_probes',
  columns: {
    east: [0, 1, 2, 0, 1, 2],
    north: [0, 0, 0, 1, 1, 1],
    elevation: [0, 0, 0, 1, 1, 1],
    eastward: [1.7, 1.3, 0.6, 0.9, 1.8, 2.3],
    northward: [0.1, -0.2, -0.3, 0.5, 0.4, -0.2],
    upward: [0, 0.2, 0.4, 0.3, -0.2, 0.1],
  },
};

const axis = [-1, 0, 1];
const grid = axis.flatMap((x) => axis.flatMap((y) => axis.map((z) => ({ x, y, z }))));
const coordinates = {
  x: grid.map(({ x }) => x),
  y: grid.map(({ y }) => y),
  z: grid.map(({ z }) => z),
};
const flow = {
  name: 'duct_flow',
  columns: {
    ...coordinates,
    u: grid.map(({ y }) => 1 - 0.25 * y ** 2),
    v: grid.map(({ z }) => -0.2 * z),
    w: grid.map(({ y }) => 0.2 * y),
  },
};
const density = {
  name: 'resin_density',
  columns: { ...coordinates, density: grid.map(({ x, y, z }) => 1 / (1 + x * x + y * y + z * z)) },
};

const slab = {
  name: 'roof_sensors',
  columns: {
    east_m: [0, 1, 2],
    north_m: [0, 1, 2],
    height_south: [1.2, 1.3, 1.4],
    height_middle: [1.3, 1.5, 1.6],
    height_north: [1.4, 1.6, 1.7],
    temp_south: [33, 31, 32],
    temp_middle: [36, 40, 35],
    temp_north: [32, 41, 39],
  },
};

export const FIELD_TASKS: readonly EvalTask[] = [
  {
    id: 'bar3d-warehouse-pallets',
    family: '3d',
    request:
      'Make a 3D bar chart of pallet counts at each aisle and bay. Put aisles on x and bays on y, with square bases 0.6 units wide.',
    dataset: counters,
    expect: {
      types: ['bar3d'],
      columns: { x: 'aisle', y: 'bay', z: 'pallets' },
      properties: { 'data.0.width': 0.6, 'data.0.depth': 0.6 },
    },
    reference: {
      data: [
        {
          type: 'bar3d',
          x: counters.columns.aisle,
          y: counters.columns.bay,
          z: counters.columns.pallets,
          width: 0.6,
          depth: 0.6,
        },
      ],
    },
  },
  {
    id: 'cone-wind-probes',
    family: '3d',
    request:
      'Show the 3D wind vector at each probe as a cone. Put each cone’s tail at its probe and use the velocity vector’s raw length.',
    dataset: wind,
    expect: {
      types: ['cone'],
      columns: {
        x: 'east',
        y: 'north',
        z: 'elevation',
        u: 'eastward',
        v: 'northward',
        w: 'upward',
      },
      properties: { 'data.0.anchor': 'tail', 'data.0.sizemode': 'raw' },
    },
    reference: {
      data: [
        {
          type: 'cone',
          x: wind.columns.east,
          y: wind.columns.north,
          z: wind.columns.elevation,
          u: wind.columns.eastward,
          v: wind.columns.northward,
          w: wind.columns.upward,
          anchor: 'tail',
          sizemode: 'raw',
          sizeref: 1,
        },
      ],
    },
  },
  {
    id: 'streamtube-duct-inlets',
    family: '3d',
    request: 'Draw the duct flow as streamtubes starting at (−1, −0.5, 0) and (−1, 0.5, 0).',
    dataset: flow,
    expect: {
      types: ['streamtube'],
      columns: { x: 'x', y: 'y', z: 'z', u: 'u', v: 'v', w: 'w' },
      properties: {
        'data.0.starts.x.0': -1,
        'data.0.starts.x.1': -1,
        'data.0.starts.y.0': -0.5,
        'data.0.starts.y.1': 0.5,
        'data.0.starts.z.0': 0,
        'data.0.starts.z.1': 0,
      },
    },
    reference: {
      data: [
        {
          type: 'streamtube',
          ...flow.columns,
          starts: { x: [-1, -1], y: [-0.5, 0.5], z: [0, 0] },
          sizeref: 0.35,
        },
      ],
    },
  },
  {
    id: 'isosurface-resin-thresholds',
    family: '3d',
    request: 'Show two resin-density isosurfaces at density 0.4 and 0.8.',
    dataset: density,
    expect: {
      types: ['isosurface'],
      columns: { x: 'x', y: 'y', z: 'z', value: 'density' },
      properties: { 'data.0.isomin': 0.4, 'data.0.isomax': 0.8, 'data.0.surface.count': 2 },
    },
    reference: {
      data: [
        {
          type: 'isosurface',
          ...coordinates,
          value: density.columns.density,
          isomin: 0.4,
          isomax: 0.8,
          surface: { count: 2 },
        },
      ],
    },
  },
  {
    id: 'volume-resin-raymarch',
    family: '3d',
    request: 'Ray-march the resin density as a volume, with opacity 0.2 and no color bar.',
    dataset: density,
    expect: {
      types: ['volume'],
      columns: { x: 'x', y: 'y', z: 'z', value: 'density' },
      properties: { 'data.0.render': 'raymarch', 'data.0.opacity': 0.2, 'data.0.showscale': false },
    },
    reference: {
      data: [
        {
          type: 'volume',
          ...coordinates,
          value: density.columns.density,
          render: 'raymarch',
          opacity: 0.2,
          showscale: false,
        },
      ],
    },
  },
  {
    id: 'volume-resin-shells',
    family: '3d',
    request: 'Render the resin density as a volume made of five translucent isosurfaces.',
    dataset: density,
    expect: {
      types: ['volume'],
      columns: { x: 'x', y: 'y', z: 'z', value: 'density' },
      properties: { 'data.0.render': 'isosurfaces', 'data.0.surface.count': 5 },
    },
    reference: {
      data: [
        {
          type: 'volume',
          ...coordinates,
          value: density.columns.density,
          render: 'isosurfaces',
          surface: { count: 5 },
          opacity: 0.2,
        },
      ],
    },
  },
  {
    id: 'surface-roof-thermal-scan',
    family: '3d',
    request:
      'Make a surface of roof height, using temperature for color. East is x, north is y, and the height and temperature rows run south, middle, north in that order.',
    dataset: slab,
    expect: {
      types: ['surface'],
      columns: {
        x: 'east_m',
        y: 'north_m',
        'z.0': 'height_south',
        'z.1': 'height_middle',
        'z.2': 'height_north',
        'surfacecolor.0': 'temp_south',
        'surfacecolor.1': 'temp_middle',
        'surfacecolor.2': 'temp_north',
      },
    },
    reference: {
      data: [
        {
          type: 'surface',
          x: slab.columns.east_m,
          y: slab.columns.north_m,
          z: [slab.columns.height_south, slab.columns.height_middle, slab.columns.height_north],
          surfacecolor: [
            slab.columns.temp_south,
            slab.columns.temp_middle,
            slab.columns.temp_north,
          ],
        },
      ],
    },
  },
];
