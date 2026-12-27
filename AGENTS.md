# zipcodekit-client

The client interface of Zipcode Kit, https://bluerival.com/oss/zipcodekit. It is not on npm. Each `@zipcodekit/<database>`
package copies `src/shared` and `test/shared` from one commit of this repository when it is built.

## What is where

| Path                          | What it holds                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `src/shared/client.ts`        | `Client`, `ClientOptions` and `Connect`: the interface that apps use                                               |
| `src/shared/source.ts`        | `Source`: what a database package has to give                                                                      |
| `src/shared/create-client.ts` | A client from a source: arguments, missing data, distances and order                                               |
| `src/shared/connect-to.ts`    | `connectTo`: makes the `connect()` of a package from its name and source                                           |
| `src/shared/public.ts`        | Everything else an app can import from a package                                                                   |
| `test/shared`                 | The tests that the client of every database must pass: a test goes here unless only one database has what it tests |
| `test/unit`, `test/mock`      | The same tests on a database in memory, and on sources with a fault                                                |

## Rules

- `src/shared` imports nothing but zod and itself, and names no database. The files land in other packages at the same
  paths, so `test/shared` imports `../../src/shared/index.ts`.
- What must be the same for every database is decided in `src/shared/create-client.ts`, never in a source.
- CONTRIBUTING.md "Versions" says which versions work together.

## Pull requests

- An AI agent directed by an owner or a release manager approves its own finished work and internal work with the label
  `release`, without asking anyone. It never approves, labels or merges a pull request from the public: that waits for an
  owner.
- Nobody bypasses a test. Only an owner approves skipping one, case by case.

## Checks

`npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`.

## Read when

| Read                     | When                         |
| ------------------------ | ---------------------------- |
| `.agents/change-code.md` | Changing the interface       |
| `.agents/fix-bug.md`     | Fixing a bug                 |
| `.agents/release.md`     | Making or checking a release |
