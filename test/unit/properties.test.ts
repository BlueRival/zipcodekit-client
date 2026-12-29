// Property tests: what an app passes in, made up by fast-check many times over, right and wrong.

import assert from 'node:assert/strict';
import {
  array,
  assert as check,
  constantFrom,
  integer,
  jsonValue,
  property,
  record,
  string,
  stringMatching,
  uniqueArray,
} from 'fast-check';
import { describe, it } from 'vitest';
import { boxAround, ClientError, connectTo } from '../../src/shared/index.ts';
import { FARTHEST_KM, kilometersBetween } from '../../src/shared/kilometers.ts';
import type { Place, ZipPoint } from '../../src/shared/records.ts';
import { mockSource } from '../mock/database.ts';

// Even over the map. double() would put nearly every place next to 0, 0.
const degrees = (most: number) =>
  integer({ min: -most * 1000, max: most * 1000 }).map(whole => whole / 1000);

const place = record({ lon: degrees(180), lat: degrees(90) });

// A way to go from a place: the direction in degrees, and how far in percent of a distance. Many
// end close to the distance, where a mistake shows.
interface Step {
  readonly direction: number;
  readonly percent: number;
}

const HERE: Step = { direction: 0, percent: 0 };
const step = record({
  direction: integer({ min: 0, max: 359 }),
  percent: integer({ min: 80, max: 105 }),
});

const radians = (angle: number): number => (angle * Math.PI) / 180;

/** Where a step ends, on the same ball that kilometersBetween() measures on. */
function placeAt(from: Place, { direction, percent }: Step, limit: number) {
  const angle = (limit * percent * Math.PI) / (100 * FARTHEST_KM);
  const [turn, lat] = [radians(direction), radians(from.lat)];
  const up = Math.asin(
    Math.sin(lat) * Math.cos(angle) +
      Math.cos(lat) * Math.sin(angle) * Math.cos(turn),
  );
  const aside = Math.atan2(
    Math.sin(turn) * Math.sin(angle) * Math.cos(lat),
    Math.cos(angle) - Math.sin(lat) * Math.sin(up),
  );
  return {
    lon: from.lon + (aside * 180) / Math.PI,
    lat: (up * 180) / Math.PI,
  };
}

const isNoZip = (text: string): boolean => !/^\d{5}$/u.test(text);

const isRefusal = (caught: Error): boolean =>
  caught instanceof ClientError && caught.code === 'invalid_argument';

/** A client on a database with these points. It counts the questions the database gets. */
async function clientOn(points: readonly ZipPoint[]) {
  const asked = { times: 0 };
  const client = await connectTo({
    name: 'mock',
    openSource: () => ({
      ...mockSource(new Map(), {}),
      loaded: async () => {
        asked.times += 1;
        return await Promise.resolve({ points: { year: 2030, layout: 1 } });
      },
      pointsNear: async () => await Promise.resolve(points),
    }),
  })({ url: 'mock://host/' });
  asked.times = 0;
  return { client, asked };
}

describe('the distance between two places', () => {
  it('is the same both ways, and never more than half around', async () => {
    await check(
      property(place, place, (one, other) => {
        const there = kilometersBetween(one, other);
        assert.ok(there >= 0 && there <= FARTHEST_KM);
        assert.ok(Math.abs(there - kilometersBetween(other, one)) < 1e-6);
      }),
    );
  });
});

describe('the box around a place', () => {
  it('holds every place that is as near as asked for', async () => {
    await check(
      property(
        place,
        step,
        integer({ min: 1, max: 500 }),
        (center, to, limit) => {
          const other = placeAt(center, to, limit);
          const box = boxAround(center, limit);
          if (box !== undefined && kilometersBetween(center, other) <= limit) {
            assert.ok(other.lon >= box.west && other.lon <= box.east);
            assert.ok(other.lat >= box.south && other.lat <= box.north);
          }
        },
      ),
      { numRuns: 1000 },
    );
  });
});

describe('near', () => {
  it('gives every point within the distance, the nearest first', async () => {
    const zips = uniqueArray(stringMatching(/^\d{5}$/u), { minLength: 1 });
    await check(
      property(
        zips,
        array(step, { minLength: 1 }),
        place,
        integer({ min: 1, max: 5000 }),
        async (codes, steps, center, limit) => {
          const points = codes.map((zip, index) => ({
            zip,
            ...placeAt(center, steps[index % steps.length] ?? HERE, limit),
            landM2: 1,
            waterM2: 0,
            tags: [],
          }));
          const { client } = await clientOn(points);
          const found = await client.near(center, limit);
          assert.deepEqual(
            new Set(found.map(({ zip }) => zip)),
            new Set(
              points
                .filter(point => kilometersBetween(center, point) <= limit)
                .map(({ zip }) => zip),
            ),
          );
          const far = found.map(({ kilometers }) => kilometers);
          assert.deepEqual(
            far,
            far.toSorted((one, other) => one - other),
          );
        },
      ),
    );
  });
});

describe('a wrong argument', () => {
  it('is refused before the database is asked', async () => {
    const { client, asked } = await clientOn([]);
    const wrong = string({ unit: 'binary' }).filter(isNoZip);
    await check(
      property(wrong, async text => {
        await assert.rejects(client.find(text), isRefusal);
        await assert.rejects(client.states(text), isRefusal);
        await assert.rejects(client.counties(text), isRefusal);
        await assert.rejects(client.inCounty(text), isRefusal);
        await assert.rejects(client.boundary(text), isRefusal);
        await assert.rejects(client.distance('80203', text), isRefusal);
      }),
    );
    assert.equal(asked.times, 0);
  });

  it('is refused for a place off the map, and a distance too far', async () => {
    const { client, asked } = await clientOn([]);
    const off = constantFrom(Number.NaN, Infinity, -Infinity, 181, -180.5);
    await check(
      property(off, place, async (number, { lon, lat }) => {
        await assert.rejects(
          client.containing({ lon: number, lat }),
          isRefusal,
        );
        await assert.rejects(client.near({ lon, lat: number }, 1), isRefusal);
        await assert.rejects(
          client.near({ lon, lat }, -Math.abs(number)),
          isRefusal,
        );
      }),
    );
    assert.equal(asked.times, 0);
  });
});

describe('the options of connect()', () => {
  const connect = connectTo({
    name: 'mock',
    openSource: () => mockSource(new Map(), {}),
  });
  const SECRET = 'mock://user:pass-word@host/';

  it('take no name that could change a statement', async () => {
    const parts = array(
      constantFrom('a', '_', '-', '1', ' ', '"', "'", '`', ';', '.', '\0', 'é'),
      { maxLength: 50 },
    );
    await check(
      property(parts, async made => {
        const name = made.join('');
        const work = connect({ url: SECRET, tables: { points: name } });
        await (/^[a-z_][\w-]{0,47}$/iu.test(name)
          ? work
          : assert.rejects(work, isRefusal));
      }),
    );
  });

  it('never put the address in an error', async () => {
    await check(
      property(string(), jsonValue(), async (key, value) => {
        const options = { [key]: value, url: SECRET };
        await connect(options).catch((caught: Error) => {
          assert.ok(isRefusal(caught));
          assert.ok(!caught.message.includes('pass-word'));
        });
      }),
    );
  });
});
