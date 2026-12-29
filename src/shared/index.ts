// What a database package builds its client from.

export type { Client, ClientOptions, Connect } from './client.ts';
export { connectTo, type Database } from './connect-to.ts';
export { ClientError, type ClientErrorCode } from './errors.ts';
export { type Box, boxAround } from './kilometers.ts';
export {
  type Areas,
  type Loaded,
  type MultiPolygon,
  type NearbyZip,
  type Part,
  PARTS,
  type Place,
  type Position,
  type Ring,
  type Tag,
  TAGS,
  type ZipCounty,
  type ZipPoint,
  type ZipState,
} from './records.ts';
export {
  multiPolygonSchema,
  zipCountySchema,
  zipPointSchema,
  zipStateSchema,
} from './row-schemas.ts';
export type { LoadedPart, Source } from './source.ts';
