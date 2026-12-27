// The options of openClient(), checked. The names go into the statements of a database, so they
// follow the rules that the zipcodekit command has for them.

import { z } from 'zod';
import type { ClientOptions } from './client.ts';
import { ClientError } from './errors.ts';
import { PARTS } from './records.ts';

const MAX_NAME = 63;
const MAX_TABLE = 48;

const nameSchema = z
  .string()
  .regex(
    /^[a-z_][\w-]*$/iu,
    'a name has only letters, digits, _ and -, and starts with a letter or _',
  )
  .max(MAX_NAME);

const optionsSchema = z
  .strictObject({
    url: z.string().min(1),
    database: nameSchema.optional(),
    schema: nameSchema.optional(),
    tables: z
      .partialRecord(z.enum(PARTS), nameSchema.max(MAX_TABLE))
      .readonly()
      .optional(),
  })
  .readonly();

interface Problem {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

/** What went wrong, without the value: the address can hold a password. */
export const problemsOf = (issues: readonly Problem[]): string =>
  issues
    .map(({ path, message }) =>
      [path.map(String).join('.'), message]
        .filter(text => text !== '')
        .join(': '),
    )
    .join('; ');

/** The options, or an `invalid_argument` that says what is wrong with them. */
export function checkOptions(options: ClientOptions): ClientOptions {
  const { data, error } = optionsSchema.safeParse(options);
  if (error !== undefined) {
    throw new ClientError(
      'invalid_argument',
      `openClient(): ${problemsOf(error.issues)}.`,
    );
  }
  return data;
}
