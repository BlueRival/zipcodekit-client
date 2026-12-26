// A client from the source of one database. What must be the same for every database is here:
// which arguments are right, which part a method needs, how far things are, and the order.

import { z } from 'zod';
import type { Client, ClientOptions } from './client.ts';
import { FARTHEST_KM, kilometersBetween } from './kilometers.ts';
import { ClientError, type ClientErrorCode } from './errors.ts';
import { problemsOf } from './options.ts';
import type { Areas, Loaded, NearbyZip, Part, ZipPoint } from './records.ts';
import { LAYOUTS_OF_A_MAJOR, type Source } from './source.ts';

const zipSchema = z.string().regex(/^\d{5}$/u, 'a ZIP code has five digits');
const placeSchema = z
  .object({
    lon: z.number().min(-180).max(180),
    lat: z.number().min(-90).max(90),
  })
  .readonly();
const kilometersSchema = z.number().positive().max(FARTHEST_KM);
const stateSchema = z
  .string()
  .regex(/^[A-Z]{2}$/u, 'a state has two capital letters, such as CO');
const countySchema = z
  .string()
  .regex(/^\d{5}$/u, 'a county has five digits, such as 08031');

function check<Schema extends z.ZodType>(
  schema: Schema,
  value: z.input<Schema>,
  method: string,
): z.output<Schema> {
  const { data, error } = schema.safeParse(value);
  if (error !== undefined) {
    throw new ClientError(
      'invalid_argument',
      `${method}(): ${problemsOf(error.issues)}.`,
    );
  }
  return data;
}

/** The command that loads a part to where the client looks. Never with the address. */
function loadCommand(
  connector: string,
  { database, schema, tables = {} }: Omit<ClientOptions, 'url'>,
  part: Part,
): string {
  const name = tables[part];
  return [
    `npx zipcodekit load --to ${connector} --include ${part}`,
    ...(database === undefined ? [] : [`--database ${database}`]),
    ...(schema === undefined ? [] : [`--schema ${schema}`]),
    ...(name === undefined ? [] : [`--tables ${part}=${name}`]),
  ].join(' ');
}

// An error of the driver, in the words of the interface.
const inOurWords = (error: Error): ClientError =>
  error instanceof ClientError
    ? error
    : new ClientError('failed', 'The database could not answer.', error);

async function ask<Answer>(work: Promise<Answer>): Promise<Answer> {
  return await work.catch((caught: Error) => {
    throw inOurWords(caught);
  });
}

type Need = (method: string, part: Part) => Promise<void>;
type Found = Awaited<ReturnType<Source['loaded']>>;

const majorOf = (layout: number): number =>
  Math.floor(layout / LAYOUTS_OF_A_MAJOR);

/** Why a part cannot be read, or undefined when it can. */
function problemWith(
  { needs }: Readonly<Pick<Source, 'needs'>>,
  found: Found,
  part: Part,
): readonly [ClientErrorCode, string] | undefined {
  const layout = found[part]?.layout;
  if (layout === undefined) {
    return [
      'not_loaded',
      `needs the ${part}, which are not in this database. Load them with:`,
    ];
  }
  if (majorOf(layout) > majorOf(needs[part])) {
    return [
      'newer_layout',
      `cannot read the ${part}: a newer major version loaded them. Update the package of the client to the version that ran:`,
    ];
  }
  return layout < needs[part]
    ? [
        'older_layout',
        `cannot read the ${part}: an older version loaded them. Load them again with:`,
      ]
    : undefined;
}

/**
 * Refuses a method whose part cannot be read. A part never leaves a database, so one that was
 * fine is not looked at again. Any other is looked at in every call: it can be loaded while the
 * app runs.
 */
function needOf(
  source: Source,
  first: Found,
  commandFor: (part: Part) => string,
): Need {
  const seen = { found: first };
  return async (method, part) => {
    if (problemWith(source, seen.found, part) === undefined) {
      return;
    }
    seen.found = await ask(source.loaded());
    const problem = problemWith(source, seen.found, part);
    if (problem !== undefined) {
      const [code, reason] = problem;
      throw new ClientError(code, `${method}() ${reason} ${commandFor(part)}`);
    }
  };
}

const yearsOf = (found: Found): Loaded =>
  Object.fromEntries(
    Object.entries(found).map(([part, { year }]) => [part, year]),
  );

const byText = (one: string, other: string): number =>
  one < other ? -1 : Number(one > other);

const sorted = (zips: readonly string[]): readonly string[] =>
  zips.toSorted(byText);

type Compare<Item> = (one: Item, other: Item) => number;

/** Compares with the first of these that sees a difference. */
const inTurn =
  <Item>(...compares: readonly Compare<Item>[]): Compare<Item> =>
  (one, other) =>
    compares.reduce((so, compare) => (so === 0 ? compare(one, other) : so), 0);

/** The one with the most land first, then the one with the most water. */
const byArea = <Share extends Areas>(
  codeOf: (share: Share) => string,
): Compare<Share> =>
  inTurn(
    (one, other) => other.landM2 - one.landM2,
    (one, other) => other.waterM2 - one.waterM2,
    (one, other) => byText(codeOf(one), codeOf(other)),
  );

const nearestFirst: Compare<NearbyZip> = inTurn(
  (one, other) => one.kilometers - other.kilometers,
  (one, other) => byText(one.zip, other.zip),
);

const pointOf = (
  points: readonly ZipPoint[],
  zip: string,
): ZipPoint | undefined => points.find(point => point.zip === zip);

type PlaceMethods = Pick<Client, 'find' | 'near'>;

const placeMethods = (source: Source, need: Need): PlaceMethods => ({
  async find(zip) {
    const wanted = check(zipSchema, zip, 'find');
    await need('find', 'points');
    return pointOf(await ask(source.points([wanted])), wanted);
  },
  async near(place, kilometers) {
    const center = check(placeSchema, place, 'near');
    const limit = check(kilometersSchema, kilometers, 'near');
    await need('near', 'points');
    const points = await ask(source.pointsNear(center, limit));
    return points
      .map(point => ({
        ...point,
        kilometers: kilometersBetween(center, point),
      }))
      .filter(point => point.kilometers <= limit)
      .toSorted(nearestFirst);
  },
});

const distanceMethod = (
  source: Source,
  need: Need,
): Pick<Client, 'distance'> => ({
  async distance(from, to) {
    const start = check(zipSchema, from, 'distance');
    const end = check(zipSchema, to, 'distance');
    await need('distance', 'points');
    const points = await ask(source.points([start, end]));
    const [one, other] = [pointOf(points, start), pointOf(points, end)];
    return one === undefined || other === undefined
      ? undefined
      : kilometersBetween(one, other);
  },
});

type RegionMethods = Pick<
  Client,
  'states' | 'inState' | 'counties' | 'inCounty'
>;

const regionMethods = (source: Source, need: Need): RegionMethods => ({
  async states(zip) {
    const wanted = check(zipSchema, zip, 'states');
    await need('states', 'states');
    const found = await ask(source.states(wanted));
    return found.toSorted(byArea(({ state }) => state));
  },
  async inState(state) {
    const wanted = check(stateSchema, state, 'inState');
    await need('inState', 'states');
    return sorted(await ask(source.inState(wanted)));
  },
  async counties(zip) {
    const wanted = check(zipSchema, zip, 'counties');
    await need('counties', 'counties');
    const found = await ask(source.counties(wanted));
    return found.toSorted(byArea(({ county }) => county));
  },
  async inCounty(county) {
    const wanted = check(countySchema, county, 'inCounty');
    await need('inCounty', 'counties');
    return sorted(await ask(source.inCounty(wanted)));
  },
});

type AreaMethods = Pick<Client, 'containing' | 'boundary'>;

const areaMethods = (source: Source, need: Need): AreaMethods => ({
  async containing(place) {
    const wanted = check(placeSchema, place, 'containing');
    await need('containing', 'boundaries');
    return sorted(await ask(source.containing(wanted)));
  },
  async boundary(zip) {
    const wanted = check(zipSchema, zip, 'boundary');
    await need('boundary', 'boundaries');
    return await ask(source.boundary(wanted));
  },
});

/** What a client is made of. */
export interface ClientParts {
  /** The name of the connector, as the zipcodekit command takes it: postgres. */
  readonly connector: string;
  readonly source: Source;
  readonly options: ClientOptions;
}

/** The client, once the database has answered. A source that cannot answer is closed. */
export async function createClient({
  connector,
  source,
  options,
}: ClientParts): Promise<Client> {
  const first = await ask(source.loaded()).catch(async (caught: Error) => {
    await source.close();
    throw caught;
  });
  const need = needOf(source, first, part =>
    loadCommand(connector, options, part),
  );
  return {
    ...placeMethods(source, need),
    ...distanceMethod(source, need),
    ...regionMethods(source, need),
    ...areaMethods(source, need),
    loaded: async () => yearsOf(await ask(source.loaded())),
    close: async () => {
      await source.close();
    },
  };
}
