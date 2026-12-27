// A mock database, in memory. It proves that the client tests can be passed, and that they fail
// for a source that breaks a promise.

import {
  ClientError,
  connectTo,
  type MultiPolygon,
  type Part,
  PARTS,
  type Place,
  type Source,
  type ZipCounty,
  type ZipState,
} from '../../src/shared/index.ts';
import type { ClientBatch } from '../shared/data.ts';
import type { ClientTarget, Location } from '../shared/client-tests.ts';

interface Table {
  readonly year: number;
  readonly batches: readonly ClientBatch[];
}

type Tables = Pick<Map<string, Table>, 'get' | 'set' | 'clear'>;

const nameOf = (part: Part, { tables = {} }: Location): string =>
  tables[part] ?? part;

const isIn = ({ lon, lat }: Place, ring: readonly (readonly number[])[]) => {
  const lons = ring.map(([x = 0]) => x);
  const lats = ring.map(([, y = 0]) => y);
  return (
    lon > Math.min(...lons) &&
    lon < Math.max(...lons) &&
    lat > Math.min(...lats) &&
    lat < Math.max(...lats)
  );
};

const holds = ({ coordinates }: MultiPolygon, place: Place): boolean =>
  coordinates.some(
    ([outer = [], ...holes]) =>
      isIn(place, outer) && !holes.some(hole => isIn(place, hole)),
  );

const stateShare = ({ state, fips, name, landM2, waterM2 }: ZipState) => ({
  state,
  fips,
  name,
  landM2,
  waterM2,
});
const countyShare = ({ county, name, state, landM2, waterM2 }: ZipCounty) => ({
  county,
  name,
  state,
  landM2,
  waterM2,
});

/** A source that gives every point, in the order they were loaded: a source may. */
export function mockSource(tables: Tables, location: Location): Source {
  const batches = (part: Part) =>
    tables.get(nameOf(part, location))?.batches ?? [];
  const points = () =>
    batches('points').flatMap(one =>
      one.part === 'points' ? one.records : [],
    );
  const states = () =>
    batches('states').flatMap(one =>
      one.part === 'states' ? one.records : [],
    );
  const counties = () =>
    batches('counties').flatMap(one =>
      one.part === 'counties' ? one.records : [],
    );
  const boundaries = () =>
    batches('boundaries').flatMap(one =>
      one.part === 'boundaries' ? one.records : [],
    );
  return {
    needs: { points: 1, states: 1, counties: 1, boundaries: 1 },
    loaded: async () =>
      await Promise.resolve(
        Object.fromEntries(
          PARTS.flatMap(part => {
            const table = tables.get(nameOf(part, location));
            return table === undefined
              ? []
              : [[part, { year: table.year, layout: 1 }]];
          }),
        ),
      ),
    points: async zips =>
      await Promise.resolve(points().filter(({ zip }) => zips.includes(zip))),
    pointsNear: async () => await Promise.resolve(points()),
    states: async wanted =>
      await Promise.resolve(
        states()
          .filter(({ zip }) => zip === wanted)
          .map(stateShare),
      ),
    inState: async wanted =>
      await Promise.resolve(
        states().flatMap(({ zip, state }) => (state === wanted ? [zip] : [])),
      ),
    counties: async wanted =>
      await Promise.resolve(
        counties()
          .filter(({ zip }) => zip === wanted)
          .map(countyShare),
      ),
    inCounty: async wanted =>
      await Promise.resolve(
        counties().flatMap(({ zip, county }) =>
          county === wanted ? [zip] : [],
        ),
      ),
    containing: async place =>
      await Promise.resolve(
        boundaries().flatMap(({ zip, geometry }) =>
          holds(geometry, place) ? [zip] : [],
        ),
      ),
    boundary: async wanted =>
      await Promise.resolve(
        boundaries().find(({ zip }) => zip === wanted)?.geometry,
      ),
    close: async () => {
      await Promise.resolve();
    },
  };
}

const ADDRESS = 'mock://admin:secret@host/';
const NOWHERE = 'mock://user:secret@nowhere/';

const refuse = (code: 'denied' | 'unreachable'): Pick<Source, 'loaded'> => ({
  loaded: async () =>
    await Promise.reject(new ClientError(code, 'The mock refuses.')),
});

// What the mock says to an address, before any question.
function refusalOf(url: string): Partial<Source> {
  if (url === NOWHERE) {
    return refuse('unreachable');
  }
  return ['admin', 'reader'].includes(new URL(url).username)
    ? {}
    : refuse('denied');
}

/** The mock database as the client tests want it, with a change of its source. */
export function mockTarget(
  change: (source: Source) => Partial<Source> = () => ({}),
): ClientTarget {
  const tables: Tables = new Map<string, Table>();
  const state = { isBroken: false };
  const store = (part: Part, table: Table, location: Location = {}): void => {
    tables.set(nameOf(part, location), table);
  };
  return {
    connect: connectTo({
      name: 'mock',
      openSource({ url, ...location }) {
        if (location.schema !== undefined) {
          throw new ClientError('not_supported', 'The mock has no schemas.');
        }
        const source = mockSource(
          location.database === undefined ? tables : new Map<string, Table>(),
          location,
        );
        return {
          ...source,
          points: async zips =>
            await (state.isBroken
              ? Promise.reject(new Error('broken'))
              : source.points(zips)),
          ...change(source),
          ...refusalOf(url),
        };
      },
    }),
    url: () => ADDRESS,
    nowhere: NOWHERE,
    lacks: ['schema'],
    loader: async location =>
      await Promise.resolve({
        prepare: async () => {
          await Promise.resolve();
        },
        async begin({ year, parts }) {
          const batches: ClientBatch[] = [];
          return await Promise.resolve({
            async write(batch: ClientBatch) {
              await Promise.resolve();
              batches.push(batch);
            },
            async commit() {
              await Promise.resolve();
              for (const part of parts) {
                const own = batches.filter(batch => batch.part === part);
                store(part, { year, batches: own }, location);
              }
            },
          });
        },
        close: async () => {
          await Promise.resolve();
        },
      }),
    async reset() {
      await Promise.resolve();
      tables.clear();
      state.isBroken = false;
    },
    addUser: async rights =>
      await Promise.resolve(
        ADDRESS.replace('admin', rights === 'read' ? 'reader' : 'stranger'),
      ),
    async breakPoints() {
      await Promise.resolve();
      state.isBroken = true;
    },
    // It has no tables that another program could make, and no connections.
    addForeignPoints: async () => {
      await Promise.resolve();
    },
    tunnel: async url =>
      await Promise.resolve({
        url,
        cut() {},
        close: async () => {
          await Promise.resolve();
        },
      }),
  };
}
