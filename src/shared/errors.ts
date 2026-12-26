// The one error of a client. No message names the address, which can hold a password.

/**
 * Why a method cannot answer:
 *
 * - `invalid_argument`: what was passed in cannot be right, such as a ZIP code of four digits.
 * - `not_loaded`: the method needs a part that is not in the database. The message says which,
 *   and the command that loads it.
 * - `not_supported`: the database has no place for an option, such as a schema.
 * - `older_layout`: an older version loaded the data, without something this one needs. Load the
 *   data again.
 * - `newer_layout`: a newer major version loaded the data. Update the package.
 * - `unreachable`: no database answers at the address.
 * - `denied`: the database refuses the user, or something the user may not do.
 * - `failed`: the database could not answer. `cause` is the error of its driver.
 */
export type ClientErrorCode =
  | 'invalid_argument'
  | 'not_loaded'
  | 'not_supported'
  | 'older_layout'
  | 'newer_layout'
  | 'unreachable'
  | 'denied'
  | 'failed';

export class ClientError extends Error {
  override readonly name = 'ClientError';
  readonly code: ClientErrorCode;

  constructor(code: ClientErrorCode, message: string, cause?: Error) {
    super(message, cause === undefined ? {} : { cause });
    this.code = code;
  }
}
