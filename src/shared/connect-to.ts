// Makes the connect() that a database package exports. A package gives only what is particular to
// its database: the name and the source.

import type { ClientOptions, Connect } from './client.ts';
import { createClient } from './create-client.ts';
import { checkOptions } from './options.ts';
import type { Source } from './source.ts';

/** What is particular to one database. */
export interface Database {
  /** The name of the connector, as the zipcodekit command takes it: postgres. */
  readonly name: string;
  /** Opens the database. The options are checked. */
  readonly openSource: (options: ClientOptions) => Source;
}

/** The connect() of a database: the same function for every one. */
export const connectTo =
  ({ name, openSource }: Database): Connect =>
  async options => {
    const checked = checkOptions(options);
    return await createClient({
      connector: name,
      options: checked,
      source: openSource(checked),
    });
  };
