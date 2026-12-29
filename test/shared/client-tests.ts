// The tests that the client of every database must pass, against a real database. They know no
// database and no test runner. A database package lists them with its own runner:
//
//   for (const { name, run } of clientTests(target)) it(name, run);

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate, setTimeout } from 'node:timers/promises';
import type {
  Client,
  ClientOptions,
  Connect,
  MultiPolygon,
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
  README_ZIP,
  STATES,
} from './data.ts';
import { blocksOf, checkExample } from './examples.ts';
import type { Tunnel } from './tunnel.ts';

/** Where the data is, without the address, which only the target knows. */
export type Location = Omit<ClientOptions, 'url'>;

/** A load of one year. */
export interface YearOfData {
  readonly year: number;
  readonly batches: readonly ClientBatch[];
}

/** The part of a connector of zipcodekit that loads data. */
export interface Loader {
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

/** Replaces the parts of these batches, with the connector of the package. */
async function load(
  target: ClientTarget,
  { year, batches }: YearOfData,
  location?: Location,
): Promise<void> {
  const connector = await target.loader(location);
  try {
    const parts = [...new Set(batches.map(({ part }) => part))];
    await connector.prepare(parts);
    const filling = await connector.begin({ year, parts });
    for (const batch of batches) {
      await filling.write(batch);
    }
    await filling.commit();
  } finally {
    await connector.close();
  }
}

/**
 * A database that the tests may do anything to. A package gives only what is particular to its
 * database: what a client has to do is in the tests here, the same for every one.
 */
export interface ClientTarget {
  readonly connect: Connect;
  /** The address of the database, for a user who may do everything. */
  url(): string;
  /** An address where no database answers. */
  readonly nowhere: string;
  /** What the database does not have, so its client refuses the option. */
  readonly lacks: readonly ('database' | 'schema')[];
  /** The connector of the package, which loads data. */
  loader(location?: Location): Promise<Loader>;
  /** Empties the database, the tables of OTHER_TABLES included. */
  reset(): Promise<void>;
  /** Adds a user who may read the loaded data or may do nothing, and gives their address. */
  addUser(rights: 'read' | 'none'): Promise<string>;
  /** Damages the loaded points, so the database cannot answer a question about them. */
  breakPoints(): Promise<void>;
  /** Makes an empty table with the name of the points, as another program would. */
  addForeignPoints(): Promise<void>;
  /** A way to the database that can be cut: openTunnel, for a database with a port. */
  tunnel(url: string): Promise<Tunnel>;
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
  options?: Partial<ClientOptions>,
): Promise<void> {
  await closing(await target.connect({ url: target.url(), ...options }), work);
}

async function closing(
  client: Client,
  work: (client: Client) => Promise<void>,
): Promise<void> {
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
  assert.deepEqual(await client.find('80001'), {
    ...point('80001', -104.98, 39.98),
    tags: ['standard'],
  });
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
    await load(target, ALL);
    await using(target, async client => {
      assert.deepEqual(await client.find('82001'), point('82001', -104.85, 41));
      assert.equal(await client.find('99999'), undefined);
    });
  },

  'find gives the tags of a ZIP code in their order': async target => {
    await load(target, ALL);
    await using(target, async client => {
      const tags = async (zip: string) => (await client.find(zip))?.tags;
      assert.deepEqual(await tags('80001'), ['standard']);
      assert.deepEqual(await tags('80002'), ['military', 'dpo']);
      assert.deepEqual(await tags('82001'), []);
    });
  },

  'near gives the ZIP codes within a distance, the nearest first':
    async target => {
      await load(target, ALL);
      await using(target, async client => {
        const [first, second, ...rest] = await client.near(DENVER, 50);
        assert.deepEqual(first, {
          ...point('80001', -104.98, 39.98),
          tags: ['standard'],
          kilometers: 0,
        });
        assert.equal(second?.zip, '80002');
        assert.deepEqual(second.tags, ['military', 'dpo']);
        assert.equal(second.kilometers.toFixed(4), String(TO_80002));
        assert.deepEqual(rest, []);
      });
    },

  'near and distance measure the same, to the meter': async target => {
    await load(target, ALL);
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
    await load(target, ALL);
    await using(target, async client => {
      const both = await client.near({ lon: 180, lat: 52 }, 10);
      assert.deepEqual(zipsOf(both), ['96901', '96902']);
      const west = await client.near({ lon: -179.99, lat: 52 }, 10);
      assert.deepEqual(zipsOf(west), ['96902', '96901']);
    });
  },

  'near takes the pole, and half of the earth': async target => {
    await load(target, ALL);
    await using(target, async client => {
      const pole = await client.near({ lon: 0, lat: 90 }, 4300);
      assert.deepEqual(zipsOf(pole), ['96901', '96902']);
      const all = await client.near({ lon: 75, lat: -40 }, 20_015);
      assert.equal(all.length, 5);
    });
  },

  'near gives more than ten thousand ZIP codes': async target => {
    await load(target, {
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
    await load(target, ALL);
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
    await load(target, ALL);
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
    await load(target, ALL);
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
    await load(target, ALL);
    await using(target, async client => {
      assert.deepEqual(await client.boundary('80001'), HOLED);
      assert.equal(await client.boundary('99999'), undefined);
    });
  },

  'every digit of a coordinate comes back': async target => {
    const [lon, lat] = [-104.123456789012, 39.123456789012];
    const geometry: MultiPolygon = {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [lon, lat],
            [-104.1, lat],
            [-104.1, 39.2],
            [lon, lat],
          ],
        ],
      ],
    };
    await load(target, {
      year: YEAR,
      batches: [
        { part: 'points', records: [point('80009', lon, lat)] },
        { part: 'boundaries', records: [{ zip: '80009', geometry }] },
      ],
    });
    await using(target, async client => {
      assert.deepEqual(await client.find('80009'), point('80009', lon, lat));
      assert.deepEqual(await client.boundary('80009'), geometry);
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
    await load(target, { year: YEAR, batches: [POINTS, STATES] });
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
    await load(target, { year: YEAR, batches: [POINTS] });
    await using(target, async client => {
      await assert.rejects(client.boundary('80001'), refusal('not_loaded'));
      await load(target, { year: YEAR + 1, batches: [BOUNDARIES] });
      assert.deepEqual(await client.boundary('80001'), HOLED);
      assert.deepEqual(await client.loaded(), {
        points: YEAR,
        boundaries: YEAR + 1,
      });
    });
  },

  'an argument that cannot be right is refused': async target => {
    await load(target, ALL);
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
      target.connect({
        url: target.url(),
        tables: { points: 'a"; DROP TABLE b' },
      }),
      refusal('invalid_argument', 'tables.points'),
    );
  },

  'an address where nothing answers is unreachable': async target => {
    await assert.rejects(
      target.connect({ url: target.nowhere }),
      refusal('unreachable'),
    );
  },

  'a part that was prepared and never filled is not loaded': async target => {
    const connector = await target.loader();
    await connector.prepare(['points']);
    await connector.close();
    await using(target, hasNoPoints);
  },

  'the table of another program is not taken for a loaded part':
    async target => {
      await target.addForeignPoints();
      await using(target, hasNoPoints);
    },

  'what the database does not have is refused': async target => {
    for (const option of target.lacks) {
      await assert.rejects(
        target.connect({ url: target.url(), [option]: 'mine' }),
        refusal('not_supported'),
      );
    }
  },

  'a question that the database cannot answer fails': async target => {
    await load(target, ALL);
    await using(target, async client => {
      await target.breakPoints();
      await assert.rejects(client.find('80001'), refusal('failed'));
    });
  },
};

const users: Readonly<Record<string, Test>> = {
  'the right to read is enough for every method': async target => {
    await load(target, ALL);
    await using(
      target,
      async client => {
        await checkAll(client);
        for (const [, , call] of CALLS) {
          await assert.doesNotReject(call(client));
        }
      },
      { url: await target.addUser('read') },
    );
  },

  'a user who may not read is denied': async target => {
    await load(target, ALL);
    await assert.rejects(
      target.connect({ url: await target.addUser('none') }),
      refusal('denied'),
    );
  },

  'a user the database does not know is denied': async target => {
    const address = new URL(target.url());
    address.username = 'nobody';
    address.password = 'wrong';
    await assert.rejects(
      target.connect({ url: address.href }),
      (error: Readonly<Error>) =>
        refusal('denied')(error) && !error.message.includes('wrong'),
    );
  },
};

// A question can meet the end of a connection that the client has not noticed yet. It then fails,
// and the client opens a new connection.
async function untilItAnswers(client: Client): Promise<void> {
  for (let tries = 0; tries < 100; tries += 1) {
    const isAnswered = await client.find('80001').then(
      () => true,
      () => false,
    );
    if (isAnswered) {
      return;
    }
    await setTimeout(50);
  }
}

async function hasNoPoints(client: Client): Promise<void> {
  assert.deepEqual(await client.loaded(), {});
  await assert.rejects(client.find('80001'), refusal('not_loaded'));
}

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
    await load(target, ALL, location);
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

  'a database that is not there never gives the data of another':
    async target => {
      if (target.lacks.includes('database')) {
        return;
      }
      await load(target, ALL);
      const opening = target.connect({
        url: target.url(),
        database: 'not_there',
      });
      // Some databases refuse it. MongoDB takes it for an empty one.
      if (!(await opening.then(() => false, refusal('denied')))) {
        await closing(await opening, hasNoPoints);
      }
    },

  'the client goes on after its connections end': async target => {
    await load(target, ALL);
    const tunnel = await target.tunnel(target.url());
    try {
      await using(
        target,
        async client => {
          await checkAll(client);
          tunnel.cut();
          await untilItAnswers(client);
          await checkAll(client);
          // The same while nobody asks: the end of a connection must not end the app.
          tunnel.cut();
          await setTimeout(100);
          await untilItAnswers(client);
          await checkAll(client);
        },
        { url: tunnel.url },
      );
    } finally {
      await tunnel.close();
    }
  },

  'a hundred questions at once are all answered': async target => {
    await load(target, ALL);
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
    const loadSet = async (batch: ClientBatch | undefined): Promise<void> => {
      await load(target, {
        year: YEAR,
        batches: batch === undefined ? [] : [batch],
      });
    };
    await loadSet(sets[0]);
    await using(target, async client => {
      await askDuring(
        async () => {
          for (const batch of [sets[1], sets[0], sets[1], sets[0]]) {
            await loadSet(batch);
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

const documents: Readonly<
  Record<string, (target: ClientTarget) => Promise<void>>
> = {
  'the example in the README prints what the README says': async target => {
    const [example = '', ...others] = blocksOf(
      readFileSync('README.md', 'utf8'),
      'ts',
    );
    assert.deepEqual(others, []);
    // Only the address differs: the one in the README has no database.
    const code = example.replace(/^const url = .*;$/mu, '');
    assert.notEqual(code, example);
    await load(target, { year: YEAR, batches: README_ZIP });
    await checkExample(code, { connect: target.connect, url: target.url() });
  },
};

/** The tests, each on an empty database. They use one database, so run them one by one. */
export function clientTests(target: ClientTarget): readonly ClientTest[] {
  return Object.entries({
    ...answers,
    ...refusals,
    ...users,
    ...surroundings,
    ...documents,
  }).map(([name, test]) => ({
    name,
    run: async (): Promise<void> => {
      await target.reset();
      await test(target);
    },
  }));
}
