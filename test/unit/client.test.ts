// The client on a mock database: a sound source passes the shared tests, one with a fault fails
// the test of that fault, and what no real database can show is checked here.

import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  checkOptions,
  ClientError,
  createClient,
  type Source,
} from '../../src/shared/index.ts';
import { mockSource, mockTarget } from '../mock/database.ts';
import { clientTests } from '../shared/client-tests.ts';

describe('the client tests, on a sound source', () => {
  for (const { name, run } of clientTests(mockTarget())) {
    it(name, run);
  }
});

const LOADED = { year: 2030, layout: 1 };

async function failures(
  change: (source: Source) => Partial<Source>,
): Promise<readonly string[]> {
  const failed: string[] = [];
  for (const { name, run } of clientTests(mockTarget(change))) {
    await run().catch(() => failed.push(name));
  }
  return failed;
}

describe('the client tests, on a source with a fault', () => {
  it('fail when it stops at ten thousand', async () => {
    const failed = await failures(source => ({
      pointsNear: async (place, kilometers) =>
        (await source.pointsNear(place, kilometers)).slice(0, 10_000),
    }));
    assert.deepEqual(failed, ['near gives more than ten thousand ZIP codes']);
  });

  it('fail when it does not look past the jump of the longitude', async () => {
    const failed = await failures(source => ({
      pointsNear: async (place, kilometers) =>
        (await source.pointsNear(place, kilometers)).filter(
          ({ lon }) => Math.abs(lon - place.lon) < 180,
        ),
    }));
    assert.ok(
      failed.includes('near looks past the line where the longitude jumps'),
    );
  });

  it('fail when it says that a part is there that is not', async () => {
    const failed = await failures(() => ({
      loaded: async () =>
        await Promise.resolve({
          points: LOADED,
          states: LOADED,
          counties: LOADED,
          boundaries: LOADED,
        }),
    }));
    assert.ok(
      failed.includes(
        'an empty database refuses every method, and says what to load',
      ),
    );
  });

  it('fail when it turns the rings around', async () => {
    const failed = await failures(source => ({
      async boundary(zip) {
        const found = await source.boundary(zip);
        return found === undefined
          ? undefined
          : {
              ...found,
              coordinates: found.coordinates.map(rings =>
                rings.map(ring => ring.toReversed()),
              ),
            };
      },
    }));
    assert.deepEqual(failed, [
      'boundary gives the area as it was loaded',
      'a part that is loaded while the app runs works at once',
    ]);
  });
});

const url = 'mock://user:secret@host';
const sound = mockSource(new Map(), {});

describe('a source that fails', () => {
  it('gives an error in the words of the interface, with its cause', async () => {
    const cause = new Error('deadlock');
    const client = await createClient({
      connector: 'mock',
      options: { url },
      source: {
        ...sound,
        loaded: async () => await Promise.resolve({ points: LOADED }),
        points: async () => await Promise.reject(cause),
      },
    });
    await assert.rejects(
      client.find('80001'),
      new ClientError('failed', 'The database could not answer.', cause),
    );
  });

  it('is closed when it fails at the start', async () => {
    const closed: string[] = [];
    await assert.rejects(
      createClient({
        connector: 'mock',
        options: { url },
        source: {
          ...sound,
          loaded: async () => await Promise.reject(new Error('broken')),
          async close() {
            await Promise.resolve();
            closed.push('closed');
          },
        },
      }),
      { code: 'failed' },
    );
    assert.deepEqual(closed, ['closed']);
  });
});

describe('the options', () => {
  it('name every place in the command that loads what is missing', async () => {
    const client = await createClient({
      connector: 'mock',
      options: { url, database: 'maps', schema: 'mine' },
      source: sound,
    });
    await assert.rejects(client.states('80001'), {
      message:
        'states() needs the states, which are not in this database. Load them with: npx zipcodekit load --to mock --include states --database maps --schema mine',
    });
  });

  it('never show the address in an error', () => {
    assert.throws(
      () => checkOptions({ url, database: 'a b' }),
      (error: Readonly<Error>) =>
        !error.message.includes('secret') && error.message.includes('database'),
    );
  });
});

describe('data of another version', () => {
  const needs = { points: 103, states: 1, counties: 1, boundaries: 1 };
  const clientOf = async (...layouts: readonly number[]) => {
    const left = [...layouts];
    return await createClient({
      connector: 'mock',
      options: { url },
      source: {
        ...sound,
        needs,
        loaded: async () =>
          await Promise.resolve({
            points: { year: 2030, layout: left.shift() ?? 0 },
          }),
      },
    });
  };

  it('is read when a newer minor version loaded it', async () => {
    const client = await clientOf(150);
    assert.equal(await client.find('80001'), undefined);
  });

  it('is refused when a newer major version loaded it', async () => {
    const client = await clientOf(201, 201);
    await assert.rejects(client.find('80001'), {
      code: 'newer_layout',
      message: /Update the package/u,
    });
  });

  it('is refused when it lacks what the client needs, until it is loaded again', async () => {
    const client = await clientOf(102, 102, 103);
    await assert.rejects(client.find('80001'), {
      code: 'older_layout',
      message: /Load them again with: npx zipcodekit load/u,
    });
    assert.equal(await client.find('80001'), undefined);
  });
});
