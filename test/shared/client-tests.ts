// The tests that the client of every database must pass, against a real database. They know no
// database and no test runner. A database package lists them with its own runner:
//
//   for (const { name, run } of clientTests(target)) it(name, run);

import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import type {
  Client,
  ClientOptions,
  Part,
  Place,
} from '../../src/shared/index.ts';
import {
  BOUNDARIES,
  type ClientBatch,
  EVERYTHING,
  HOLED,
  point,
  POINTS,
  STATES,
} from './data.ts';

/** Where the data is, without the address, which only the target knows. */
export type Location = Omit<ClientOptions, 'url'>;

/** A load of one year. */
export interface YearOfData {
  readonly year: number;
  readonly batches: readonly ClientBatch[];
}

/** The part of a connector of zipcodekit that loads data. */
interface Loader {
  prepare(parts: readonly Part[]): Promise<void>;
  begin(dataset: {
    readonly year: number;
    readonly parts: readonly Part[];
  }): Promise<{
    write(batch: ClientBatch): Promise<void>;
    commit(): Promise<void>;
  }>;
  close(): Promise<void>;
}

/** Loads the data with a connector, and closes it. For the `load` of a target. */
export async function loadWith(
  connector: Loader,
  { year, batches }: YearOfData,
): Promise<void> {
  try {
    const parts = [...new Set(batches.map(({ part }) => part))];
    await connector.prepare(parts);
    const load = await connector.begin({ year, parts });
    for (const batch of batches) {
      await load.write(batch);
    }
    await load.commit();
  } finally {
    await connector.close();
  }
}

/** A database that the tests may do anything to. */
export interface ClientTarget {
  /** A new client, for the database that the tests fill. */
  open(location?: Location): Promise<Client>;
  /** A client for an address where no database answers. */
  openNowhere(): Promise<Client>;
  /** Replaces the parts of these batches, with the connector of the package. */
  load(data: YearOfData, location?: Location): Promise<void>;
  /** Empties the database, the tables of OTHER_TABLES included. */
  reset(): Promise<void>;
}

/** The names that the tests choose for the tables of a second location. */
export const OTHER_TABLES = {
  points: 'other_points',
  states: 'other_states',
  counties: 'other_counties',
  boundaries: 'other_boundaries',
} as const;

export interface ClientTest {
  readonly name: string;
  readonly run: () => Promise<void>;
}

const YEAR = 2030;
const ALL = { year: YEAR, batches: EVERYTHING };
const DENVER: Place = { lon: -104.98, lat: 39.98 };
// Between the points of 80001 and 80002, on a ball with a radius of 6371.0088 km.
const TO_80002 = 4.2029;

async function using(
  target: ClientTarget,
  work: (client: Client) => Promise<void>,
  location?: Location,
): Promise<void> {
  const client = await target.open(location);
  try {
    await work(client);
  } finally {
    await client.close();
  }
}

const zipsOf = (list: readonly { readonly zip: string }[]): readonly string[] =>
  list.map(({ zip }) => zip);

const refusal =
  (code: string, ...words: readonly string[]) =>
  (error: Readonly<Error>): boolean =>
    'code' in error &&
    error.code === code &&
    words.every(word => error.message.includes(word));

type Call = readonly [
  method: string,
  part: Part,
  call: (client: Client) => Promise<object | string | number | undefined>,
];

/** Every method that needs a part, with arguments that are right. */
const CALLS: readonly Call[] = [
  ['find', 'points', async client => await client.find('80001')],
  ['near', 'points', async client => await client.near(DENVER, 5)],
  [
    'distance',
    'points',
    async client => await client.distance('80001', '80002'),
  ],
  ['states', 'states', async client => await client.states('80001')],
  ['inState', 'states', async client => await client.inState('CO')],
  ['counties', 'counties', async client => await client.counties('80001')],
  ['inCounty', 'counties', async client => await client.inCounty('08059')],
  ['containing', 'boundaries', async client => await client.containing(DENVER)],
  ['boundary', 'boundaries', async client => await client.boundary('80001')],
];

/** Every method, with an argument that cannot be right. */
const WRONG: Readonly<Record<string, Call[2]>> = {
  find: async client => await client.find('8000'),
  near: async client => await client.near({ lon: -104.98, lat: 91 }, 5),
  'near ': async client => await client.near(DENVER, 0),
  distance: async client => await client.distance('80001', '80001-1234'),
  states: async client => await client.states("80001' OR ''='"),
  inState: async client => await client.inState('co'),
  counties: async client => await client.counties(''),
  inCounty: async client => await client.inCounty('059'),
  containing: async client => await client.containing({ lon: 181, lat: 0 }),
  boundary: async client => await client.boundary('ABCDE'),
};

async function checkAll(client: Client): Promise<void> {
  assert.deepEqual(await client.find('80001'), point('80001', -104.98, 39.98));
  assert.deepEqual(zipsOf(await client.near(DENVER, 50)), ['80001', '80002']);
  assert.deepEqual(await client.inState('WY'), ['82001', '82002']);
  assert.deepEqual(await client.inCounty('08059'), ['80001']);
  assert.deepEqual(await client.containing({ lon: -104.99, lat: 39.91 }), [
    '80001',
  ]);
}

// As many ZIP codes as a crowd needs at one place. Two crowds have none in common.
const CROWD: Place = { lon: -90, lat: 35 };
const crowd = (digit: string, count: number): ClientBatch => ({
  part: 'points',
  records: Array.from({ length: count }, (_, index) =>
    point(`${digit}${String(index).padStart(4, '0')}`, CROWD.lon, CROWD.lat),
  ),
});

type Test = (target: ClientTarget) => Promise<void>;

const answers: Readonly<Record<string, Test>> = {
  'find gives the point and the size of a ZIP code': async target => {
    await target.load(ALL);
    await using(target, async client => {
      assert.deepEqual(await client.find('82001'), point('82001', -104.85, 41));
      assert.equal(await client.find('99999'), undefined);
    });
  },

  'near gives the ZIP codes within a distance, the nearest first':
    async target => {
      await target.load(ALL);
      await using(target, async client => {
        const [first, second, ...rest] = await client.near(DENVER, 50);
        assert.deepEqual(first, {
          ...point('80001', -104.98, 39.98),
          kilometers: 0,
        });
        assert.equal(second?.zip, '80002');
        assert.equal(second.kilometers.toFixed(4), String(TO_80002));
        assert.deepEqual(rest, []);
      });
    },

  'near and distance measure the same, to the meter': async target => {
    await target.load(ALL);
    await using(target, async client => {
      const far = (await client.distance('80001', '80002')) ?? 0;
      assert.equal(far.toFixed(4), String(TO_80002));
      assert.deepEqual(zipsOf(await client.near(DENVER, far + 0.001)), [
        '80001',
        '80002',
      ]);
      assert.deepEqual(zipsOf(await client.near(DENVER, far - 0.001)), [
        '80001',
      ]);
      assert.equal(await client.distance('80001', '80001'), 0);
      assert.equal(await client.distance('80001', '99999'), undefined);
    });
  },

  'near looks past the line where the longitude jumps': async target => {
    await target.load(ALL);
    await using(target, async client => {
      const both = await client.near({ lon: 180, lat: 52 }, 10);
      assert.deepEqual(zipsOf(both), ['96901', '96902']);
      const west = await client.near({ lon: -179.99, lat: 52 }, 10);
      assert.deepEqual(zipsOf(west), ['96902', '96901']);
    });
  },

  'near takes the pole, and half of the earth': async target => {
    await target.load(ALL);
    await using(target, async client => {
      const pole = await client.near({ lon: 0, lat: 90 }, 4300);
      assert.deepEqual(zipsOf(pole), ['96901', '96902']);
      const all = await client.near({ lon: 75, lat: -40 }, 20_015);
      assert.equal(all.length, 5);
    });
  },

  'near gives more than ten thousand ZIP codes': async target => {
    await target.load({
      year: YEAR,
      batches: [crowd('1', 10_000), crowd('2', 2000)],
    });
    await using(target, async client => {
      const found = zipsOf(await client.near(CROWD, 1));
      assert.equal(new Set(found).size, 12_000);
      assert.deepEqual([found[0], found.at(-1)], ['10000', '21999']);
    });
  },

  'states and counties put the largest share first': async target => {
    await target.load(ALL);
    await using(target, async client => {
      assert.deepEqual(await client.states('82001'), [
        { state: 'WY', fips: '56', name: 'Wyoming', landM2: 700, waterM2: 5 },
        { state: 'CO', fips: '08', name: 'Colorado', landM2: 100, waterM2: 50 },
      ]);
      const halves = await client.states('82002');
      assert.deepEqual(
        halves.map(({ state }) => state),
        ['CO', 'WY'],
      );
      const counties = await client.counties('82001');
      assert.deepEqual(
        counties.map(({ county }) => county),
        ['56021', '56001', '08069', '08123'],
      );
      assert.deepEqual(await client.counties('80001'), [
        {
          county: '08059',
          name: "O'Brien County",
          state: 'CO',
          landM2: 900,
          waterM2: 5,
        },
      ]);
      assert.deepEqual(await client.states('99999'), []);
    });
  },

  'inState and inCounty give the ZIP codes in order': async target => {
    await target.load(ALL);
    await using(target, async client => {
      assert.deepEqual(await client.inState('CO'), [
        '80001',
        '80002',
        '82001',
        '82002',
      ]);
      assert.deepEqual(await client.inCounty('56021'), ['82001']);
      assert.deepEqual(await client.inState('TX'), []);
    });
  },

  'containing knows holes and second areas': async target => {
    await target.load(ALL);
    await using(target, async client => {
      const at = async (lon: number, lat: number) =>
        await client.containing({ lon, lat });
      assert.deepEqual(await at(-104.99, 39.91), ['80001']);
      assert.deepEqual(await at(-104.95, 39.95), ['80002']);
      assert.deepEqual(await at(-104.75, 39.95), ['80002']);
      assert.deepEqual(await at(-100, 39.95), []);
    });
  },

  'boundary gives the area as it was loaded': async target => {
    await target.load(ALL);
    await using(target, async client => {
      assert.deepEqual(await client.boundary('80001'), HOLED);
      assert.equal(await client.boundary('99999'), undefined);
    });
  },
};

const refusals: Readonly<Record<string, Test>> = {
  'an empty database refuses every method, and says what to load':
    async target => {
      await using(target, async client => {
        assert.deepEqual(await client.loaded(), {});
        for (const [method, part, call] of CALLS) {
          await assert.rejects(
            call(client),
            refusal('not_loaded', `${method}()`, `--include ${part}`),
          );
        }
      });
    },

  'a method works when its part is loaded, and only then': async target => {
    await target.load({ year: YEAR, batches: [POINTS, STATES] });
    await using(target, async client => {
      assert.deepEqual(await client.loaded(), { points: YEAR, states: YEAR });
      for (const [method, part, call] of CALLS) {
        const answer = call(client);
        await (part === 'points' || part === 'states'
          ? assert.doesNotReject(answer)
          : assert.rejects(answer, refusal('not_loaded', `${method}()`)));
      }
    });
  },

  'a part that is loaded while the app runs works at once': async target => {
    await target.load({ year: YEAR, batches: [POINTS] });
    await using(target, async client => {
      await assert.rejects(client.boundary('80001'), refusal('not_loaded'));
      await target.load({ year: YEAR + 1, batches: [BOUNDARIES] });
      assert.deepEqual(await client.boundary('80001'), HOLED);
      assert.deepEqual(await client.loaded(), {
        points: YEAR,
        boundaries: YEAR + 1,
      });
    });
  },

  'an argument that cannot be right is refused': async target => {
    await target.load(ALL);
    await using(target, async client => {
      for (const [method, call] of Object.entries(WRONG)) {
        await assert.rejects(
          call(client),
          refusal('invalid_argument', `${method.trim()}(): `),
        );
      }
    });
  },

  'an option that cannot be right is refused': async target => {
    await assert.rejects(
      target.open({ tables: { points: 'a"; DROP TABLE b' } }),
      refusal('invalid_argument', 'tables.points'),
    );
  },

  'an address where nothing answers is unreachable': async target => {
    await assert.rejects(target.openNowhere(), refusal('unreachable'));
  },
};

// Asks again and again, from before the work starts until it has ended.
async function askDuring(
  work: () => Promise<void>,
  question: () => Promise<void>,
): Promise<void> {
  const state = { isOver: false };
  const asking = (async () => {
    do {
      await question();
      // Lets the work go on when a question never waits, as in a database in memory.
      await setImmediate();
    } while (!state.isOver);
  })();
  try {
    await work();
  } finally {
    state.isOver = true;
    await asking;
  }
}

const surroundings: Readonly<Record<string, Test>> = {
  'the tables that a person named are read, and no others': async target => {
    const location: Location = { tables: OTHER_TABLES };
    await target.load(ALL, location);
    await using(target, checkAll, location);
    await using(target, async client => {
      assert.deepEqual(await client.loaded(), {});
    });
    await target.reset();
    await using(
      target,
      async client => {
        await assert.rejects(
          client.find('80001'),
          refusal('not_loaded', `--tables points=${OTHER_TABLES.points}`),
        );
      },
      location,
    );
  },

  'a hundred questions at once are all answered': async target => {
    await target.load(ALL);
    await using(target, async client => {
      const found = await Promise.all(
        Array.from({ length: 100 }, async (_, index) =>
          index % 2 === 0
            ? await client.find('80001')
            : await client.find('80002'),
        ),
      );
      assert.deepEqual(
        found.map(one => one?.zip),
        Array.from({ length: 50 }, () => ['80001', '80002']).flat(),
      );
    });
  },

  'new data arrives whole, and no question fails meanwhile': async target => {
    const sets = [crowd('1', 200), crowd('2', 200)];
    const seen = new Set<string>();
    const load = async (batch: ClientBatch | undefined): Promise<void> => {
      await target.load({
        year: YEAR,
        batches: batch === undefined ? [] : [batch],
      });
    };
    await load(sets[0]);
    await using(target, async client => {
      await askDuring(
        async () => {
          for (const batch of [sets[1], sets[0], sets[1], sets[0]]) {
            await load(batch);
          }
        },
        async () => {
          seen.add(zipsOf(await client.near(CROWD, 1)).join(' '));
        },
      );
    });
    const whole = sets.map(({ records }) => zipsOf(records).join(' '));
    assert.deepEqual(
      [...seen].filter(zips => !whole.includes(zips)),
      [],
    );
  },
};

/** The tests, each on an empty database. They use one database, so run them one by one. */
export function clientTests(target: ClientTarget): readonly ClientTest[] {
  return Object.entries({ ...answers, ...refusals, ...surroundings }).map(
    ([name, test]) => ({
      name,
      run: async (): Promise<void> => {
        await target.reset();
        await test(target);
      },
    }),
  );
}
