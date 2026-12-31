// What the methods of a client answer with.

/** What the data has. Each part is loaded on its own, so a database can be without some. */
export const PARTS = ['points', 'states', 'counties', 'boundaries'] as const;
export type Part = (typeof PARTS)[number];

/** The year of the data of each part that is in the database. */
export type Loaded = Readonly<Partial<Record<Part, number>>>;

/** A place, in degrees. */
export interface Place {
  readonly lon: number;
  readonly lat: number;
}

/** How much land and water there is, in square meters. */
export interface Areas {
  readonly landM2: number;
  readonly waterM2: number;
}

/** What is known of a ZIP code: its type, and the mail system of a military one. */
export const TAGS = [
  'standard',
  'po-box',
  'single-organization',
  'military',
  'apo',
  'fpo',
  'dpo',
] as const;
export type Tag = (typeof TAGS)[number];

/**
 * A ZIP code, with a point inside its area and the size of the area. One without an area has
 * the point of its place, and 0 for its land and its water.
 */
export interface ZipPoint extends Place, Areas {
  readonly zip: string;
  /** The type. It is `standard` when the type is not known, and empty in data loaded by zipcodekit 0.5.3 or older. */
  readonly tags: readonly Tag[];
}

/** A ZIP code near a place. */
export interface NearbyZip extends ZipPoint {
  /** From the place to the point of the ZIP code, in a straight line over the ground. */
  readonly kilometers: number;
}

/** A state that a ZIP code is in, and how much of the ZIP code is there. */
export interface ZipState extends Areas {
  /** The two letters of the state: CO. */
  readonly state: string;
  /** The number of the state, with two digits: 08. */
  readonly fips: string;
  readonly name: string;
}

/** A county that a ZIP code is in, and how much of the ZIP code is there. */
export interface ZipCounty extends Areas {
  /** The number of the county, with five digits: 08031. */
  readonly county: string;
  readonly name: string;
  /** The two letters of the state of the county. */
  readonly state: string;
}

export type Position = readonly [lon: number, lat: number];
export type Ring = readonly Position[];

/** The area of a ZIP code, as GeoJSON has it. */
export interface MultiPolygon {
  readonly type: 'MultiPolygon';
  readonly coordinates: readonly (readonly Ring[])[];
}
