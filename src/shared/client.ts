// The one interface of a client. Each @zipcodekit/<database> package exports an openClient()
// that gives it, so an app changes its database with the name of the package and the address.

import type {
  Loaded,
  MultiPolygon,
  NearbyZip,
  Part,
  Place,
  ZipCounty,
  ZipPoint,
  ZipState,
} from './records.ts';

/**
 * Looks up the ZIP codes in one database. It changes nothing there, and answers any number of
 * calls at once.
 *
 * A method whose part is not in the database rejects with the code `not_loaded`. A ZIP code
 * that is not in the data is never an error: the answer is undefined, or an empty list.
 */
export interface Client {
  /** The point and the size of a ZIP code. Needs `points`. */
  find(zip: string): Promise<ZipPoint | undefined>;
  /** The ZIP codes whose point is this near to a place, the nearest first. Needs `points`. */
  near(place: Place, kilometers: number): Promise<readonly NearbyZip[]>;
  /**
   * The kilometers between the points of two ZIP codes, or undefined when one of them is not
   * in the data. Needs `points`.
   */
  distance(from: string, to: string): Promise<number | undefined>;
  /** The states a ZIP code is in, the one with the most of its land first. Needs `states`. */
  states(zip: string): Promise<readonly ZipState[]>;
  /** The ZIP codes in a state, by its two letters, in order. Needs `states`. */
  inState(state: string): Promise<readonly string[]>;
  /** The counties a ZIP code is in, the one with the most of its land first. Needs `counties`. */
  counties(zip: string): Promise<readonly ZipCounty[]>;
  /** The ZIP codes in a county, by its five digits, in order. Needs `counties`. */
  inCounty(county: string): Promise<readonly string[]>;
  /**
   * The ZIP codes whose area holds a place, in order: one, or none. A place on the line
   * between two areas can be in both. Needs `boundaries`.
   */
  containing(place: Place): Promise<readonly string[]>;
  /** The area of a ZIP code, as GeoJSON. Needs `boundaries`. */
  boundary(zip: string): Promise<MultiPolygon | undefined>;
  /** The parts that are in the database now, with the year of each. */
  loaded(): Promise<Loaded>;
  /** Ends the connections. */
  close(): Promise<void>;
}

/** Where the data is: the same choices that were made when it was loaded. */
export interface ClientOptions {
  /** The address of the database. */
  readonly url: string;
  /** The database, when it is not the one in the address. */
  readonly database?: string | undefined;
  /** The schema inside the database. */
  readonly schema?: string | undefined;
  /** The names of the tables, when they were chosen. */
  readonly tables?: Readonly<Partial<Record<Part, string>>> | undefined;
}

/** Connects to a database. What each @zipcodekit/<database> package exports as `openClient`. */
export type OpenClient = (options: ClientOptions) => Promise<Client>;
