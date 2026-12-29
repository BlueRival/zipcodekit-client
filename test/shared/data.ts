// The ZIP codes that the client tests load. They are invented, and small enough to check by eye.

import type {
  MultiPolygon,
  Ring,
  ZipCounty,
  ZipPoint,
  ZipState,
} from '../../src/shared/index.ts';

type InZip<Share> = Share & { readonly zip: string };

/** Records of one part, as a connector of zipcodekit loads them. */
export type ClientBatch =
  | { readonly part: 'points'; readonly records: readonly ZipPoint[] }
  | { readonly part: 'states'; readonly records: readonly InZip<ZipState>[] }
  | { readonly part: 'counties'; readonly records: readonly InZip<ZipCounty>[] }
  | {
      readonly part: 'boundaries';
      readonly records: readonly {
        readonly zip: string;
        readonly geometry: MultiPolygon;
      }[];
    };

// A square, counterclockwise, as an outer ring of GeoJSON is.
const square = (west: number, south: number, size: number): Ring => [
  [west, south],
  [west + size, south],
  [west + size, south + size],
  [west, south + size],
  [west, south],
];

export const point = (zip: string, lon: number, lat: number): ZipPoint => ({
  zip,
  lon,
  lat,
  landM2: 1000,
  waterM2: 10,
  tags: [],
});

export const POINTS: ClientBatch = {
  part: 'points',
  records: [
    { ...point('80001', -104.98, 39.98), tags: ['standard'] },
    { ...point('80002', -104.95, 39.95), tags: ['military', 'dpo'] },
    point('82001', -104.85, 41),
    // On both sides of the line where the longitude jumps from 180 to -180.
    point('96901', 179.95, 52),
    point('96902', -179.95, 52),
  ],
};

const colorado = { state: 'CO', fips: '08', name: 'Colorado' };
const wyoming = { state: 'WY', fips: '56', name: 'Wyoming' };

/** 82001 has most of its land in the second state of the alphabet. 82002 is half in each. */
export const STATES: ClientBatch = {
  part: 'states',
  records: [
    { zip: '80002', ...colorado, landM2: 900, waterM2: 5 },
    { zip: '80001', ...colorado, landM2: 900, waterM2: 5 },
    { zip: '82001', ...colorado, landM2: 100, waterM2: 50 },
    { zip: '82001', ...wyoming, landM2: 700, waterM2: 5 },
    { zip: '82002', ...wyoming, landM2: 300, waterM2: 0 },
    { zip: '82002', ...colorado, landM2: 300, waterM2: 0 },
  ],
};

/** The counties of 82001 differ in land, then in water, then in nothing but their number. */
export const COUNTIES: ClientBatch = {
  part: 'counties',
  records: [
    {
      zip: '80001',
      county: '08059',
      name: "O'Brien County",
      state: 'CO',
      landM2: 900,
      waterM2: 5,
    },
    {
      zip: '82001',
      county: '08123',
      name: 'Weld County',
      state: 'CO',
      landM2: 100,
      waterM2: 5,
    },
    {
      zip: '82001',
      county: '08069',
      name: 'Larimer County',
      state: 'CO',
      landM2: 100,
      waterM2: 5,
    },
    {
      zip: '82001',
      county: '56001',
      name: 'Albany County',
      state: 'WY',
      landM2: 100,
      waterM2: 9,
    },
    {
      zip: '82001',
      county: '56021',
      name: 'Laramie County',
      state: 'WY',
      landM2: 700,
      waterM2: 0,
    },
  ],
};

/** 80002 fills the hole of 80001, and has a second area to the east. */
export const HOLED: MultiPolygon = {
  type: 'MultiPolygon',
  coordinates: [
    [square(-105, 39.9, 0.1), square(-104.96, 39.94, 0.02).toReversed()],
  ],
};

export const BOUNDARIES: ClientBatch = {
  part: 'boundaries',
  records: [
    { zip: '80001', geometry: HOLED },
    {
      zip: '80002',
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [square(-104.96, 39.94, 0.02)],
          [square(-104.8, 39.9, 0.1)],
        ],
      },
    },
  ],
};

export const EVERYTHING: readonly ClientBatch[] = [
  POINTS,
  STATES,
  COUNTIES,
  BOUNDARIES,
];

const denver = { landM2: 2830222, waterM2: 0 };

/** 80203 as it is in the data of 2026, for the example in the README. */
export const README_ZIP: readonly ClientBatch[] = [
  {
    part: 'points',
    records: [
      {
        zip: '80203',
        lon: -104.982764,
        lat: 39.731419,
        ...denver,
        tags: ['standard'],
      },
    ],
  },
  { part: 'states', records: [{ zip: '80203', ...colorado, ...denver }] },
  {
    part: 'counties',
    records: [
      {
        zip: '80203',
        county: '08031',
        name: 'Denver County',
        state: 'CO',
        ...denver,
      },
    ],
  },
];
