// What a database package has to give. Everything that must be the same for every database is
// in create-client.ts, so a source only reads: it checks no argument, and promises no order.

import type {
  MultiPolygon,
  Part,
  Place,
  ZipCounty,
  ZipPoint,
  ZipState,
} from './records.ts';

/** What a database remembers of a part. */
export interface LoadedPart {
  readonly year: number;
  /** The version of the tables that the data was loaded into. */
  readonly layout: number;
}

/**
 * How many layouts a major version has. Within them a layout only adds to the one before, so an
 * older client reads newer data. A change that would break it starts the next hundred, in a new
 * major version.
 */
export const LAYOUTS_OF_A_MAJOR = 100;

export interface Source {
  /** The oldest layout of each part that this source can read. */
  readonly needs: Readonly<Record<Part, number>>;
  loaded(): Promise<Readonly<Partial<Record<Part, LoadedPart>>>>;
  /** The points of those of the ZIP codes that are in the data. */
  points(zips: readonly string[]): Promise<readonly ZipPoint[]>;
  /**
   * Every point that is this near to the place. More than those is fine: how far a point is,
   * is decided in one place for every database. So a source asks for a little more than it was
   * asked for, because databases differ on the shape of the earth.
   */
  pointsNear(place: Place, kilometers: number): Promise<readonly ZipPoint[]>;
  states(zip: string): Promise<readonly ZipState[]>;
  inState(state: string): Promise<readonly string[]>;
  counties(zip: string): Promise<readonly ZipCounty[]>;
  inCounty(county: string): Promise<readonly string[]>;
  containing(place: Place): Promise<readonly string[]>;
  boundary(zip: string): Promise<MultiPolygon | undefined>;
  close(): Promise<void>;
}
