# Contributing to zipcodekit-client

Thank you for helping. Everyone who takes part follows the [code of conduct](CODE_OF_CONDUCT.md).

- To report a bug or ask for a feature, open an issue and pick its form.
- To report a vulnerability, never open an issue: follow [SECURITY.md](SECURITY.md).
- To change the code or the documentation, open a pull request.

## Build and test

Use the Node.js version in `.nvmrc`, then run `npm ci`.

The tests need no database: a mock in memory stands in for one.

| Command             | What it does                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `npm run format`    | Formats every file with Prettier.                                                          |
| `npm run lint`      | Runs oxlint and refuses comments that switch a check off.                                  |
| `npm run typecheck` | Checks the types of the code and its tests.                                                |
| `npm test`          | Runs the tests. Fails when any kind of coverage is below 90 percent.                       |
| `npm run metrics`   | Runs the tests and records coverage, test time and package size in `.github/metrics.json`. |

- Write the test first and see it fail.
- The code has no `any`, no `unknown`, no type assertion, no `!` after a value, and no function that calls itself. The
  linter refuses each one.
- A commit runs the formatter, the linter and the type check. GitHub runs every check on each pull request, and the
  tests on the oldest and the newest version of Node.js that `engines` in `package.json` allows.

`.github/pipeline.json` holds what GitHub runs, and on which versions of Node.js.

## Open a pull request

1. Fork the repository on GitHub, make a branch from `main`, and open a pull request against `main`.
2. Fill in every section of the pull request template.
3. The description states the scope of the change on one line: `change_scope: revision`, `change_scope: minor` or
   `change_scope: major`.
4. The section `## Change log` lists each thing a user of zipcodekit-client would notice, one item each. A change with
   nothing for users has one item that starts with `Internal:`.
5. Do not set the version, and do not edit `CHANGELOG.md`. The release bot writes them.

## Versions

- Every `@zipcodekit/<database>` package, zipcodekit and this repository have the same major and minor version. The last
  number of each is its own. Two database packages of one line can take each other's place.
- All of them stay at version 0 until their owner decides otherwise. A test in each repository fails when the version
  leaves 0, so the release queue cannot merge one that does.
- When one of them needs a new minor version, all of them get it, released together. The change log of each says why,
  also where nothing else changed.
- In version 0, a minor version may change or remove part of the interface. From version 1 on it may only add.
- An app may be older than the zipcodekit that loaded its data, within one major version. So the tables only ever get
  additions within a major version, version 0 included.
- A new method, or a new table column that a method reads, is a minor version of every package.
- In version 0, `change_scope: major` gives the next minor version, and `minor` gives only the next last number. Check
  that in the release workflow that `.github/workflows/release.yml` names: before v0.0.7 of `.github-oss`, `minor` gives
  the next minor version, and `major` gives 1.0.0.
- `LAYOUTS_OF_A_MAJOR` in `src/shared/source.ts` is how a client sees that data is too old or too new for it.

## Where a test of the client goes

- A behavior that every database has is tested in `test/shared/client-tests.ts`. Every package runs those tests against
  its own database, so what they cover is the same everywhere. Most tests of the client are there.
- The example in the README of each package is run by `test/shared/client-tests.ts`. A comment after a `console.log()` is
  the value it prints, and the test compares the two.
- A package itself tests only what no other database has.
- What a test needs to know of a database, such as how to add a user, is a member of `ClientTarget`. Each package gives
  it, and holds no test of it.

## Releases

Every change reaches `main` through a pull request, and every merged pull request is a release: a tag and a GitHub
release. Nothing goes to npm. A database package names the commit of the release that it is built from.

Who may approve a pull request:

| Role               | Who                                                                            | May open a pull request on      | May approve                                                                            |
| ------------------ | ------------------------------------------------------------------------------ | ------------------------------- | -------------------------------------------------------------------------------------- |
| Owner or admin     | The admins of the organization, the `maintainers` team                         | Anything                        | Anything: their own work, internal work, and work from the public or an unknown source |
| Release manager    | Some people, and a personal AI agent directed by an owner or a release manager | Anything                        | Their own work and internal work. Never work from the public or an unknown source      |
| Internal developer | The other engineers of the organization                                        | Private and public repositories | Nothing                                                                                |
| Public developer   | Everyone else                                                                  | Public repositories             | Nothing                                                                                |

- An approval is an approving review, or the label `release`. It counts for the current head commit only.
- Owners and release managers approve their own finished work with the label `release`, without asking anyone. GitHub
  does not let an author review their own pull request.
- A pull request from the public waits for an owner. A release manager or an AI agent reviews it and comments, and never
  approves, labels or merges it.
- A pull request from Dependabot is internal work. Whoever approves it first checks that only versions change, and that
  each pinned commit is the one of its release.
- The release queue checks the role of the account that approved, at that moment. Today it accepts only an account with
  the admin role: https://github.com/BlueRival/.github-oss/issues/49 adds release managers. The write role is not enough.
- The bot does the merging, through a bypass that works only on pull requests. It never pushes to `main`.

Nobody bypasses a test, in any role:

- Nothing merges into `main` past a required test that failed, was skipped or did not run. Only an owner approves
  skipping a test or an exception to one, case by case, on the pull request.
- The release tests that a merge to `main` starts are never disabled or bypassed, not even by an owner. The one exception
  is a stuck release, or a circular dependency that cannot be solved with the test on. An owner approves that one case,
  and the test is on again right after it.

Each GitHub release has the files that a database package takes, with their build provenance signed through Sigstore.
The shared workflow signs, so to check them:
`gh attestation verify zipcodekit-client-<version>.tgz --repo BlueRival/zipcodekit-client --signer-repo BlueRival/.github-oss`.

The steps are in the workflow that BlueRival's open-source projects share, https://github.com/BlueRival/.github-oss.
`.github/pipeline.json` holds what is particular to zipcodekit-client, and `.github/workflows/release.yml` names the exact
commit of the shared workflow that zipcodekit-client uses.

1. The pull request description has one line that states the scope of the change:
   - `change_scope: revision` for a fix, or a change users do not notice. 2.1.4 becomes 2.1.5.
   - `change_scope: minor` for a new feature that keeps existing code working. 2.1.4 becomes 2.2.0.
   - `change_scope: major` for a change that can break existing code. 2.1.4 becomes 3.0.0.
   - In version 0, `major` gives the next minor version, so 0.4.5 becomes 0.5.0. `minor` and `revision` give 0.4.6.
2. The description has a section `## Change log`: a list with one item for each thing a user of zipcodekit-client would
   notice. A change with nothing for users has one item that starts with `Internal:`. A description without the
   section, or with an empty one, fails the check `Description`.
3. A pull request enters the release queue only when someone who may do so approves its current head commit. Passing checks alone
   never merge anything. There are three ways to approve:
   - an approving review on GitHub;
   - the label `release`, for your own pull request, because GitHub does not let the author of a pull
     request approve it. The label does not count on a pull request from a fork;
   - Actions, Release, Run workflow, or `gh workflow run release.yml -f pull_request=<number>`.

   A push after the approval needs a new approval. Pull requests are merged one at a time, in the order they were
   approved. At its turn, the queue puts the branch on top of `main` as it is then, and adds one commit last. That
   commit sets the version in `package.json` and `package-lock.json`, and writes the release, with its version, the
   day and those items, at the top of `CHANGELOG.md`. Do not set the version or write that file by hand. When the
   branch does not apply on `main`, the queue says so on the pull request and moves on: rebase the branch on `main`,
   push, and approve it again.

4. Lint and the type checks run on the latest LTS version of Node.js, and the tests on each supported version. Every
   check has to pass before the merge: lint, the type checks, the tests, CodeQL, Socket, the dependency review and npm
   audit. When the service of Socket is down, the queue merges without its result, and opens an issue to read it later.
5. The queue marks that commit with the checks `Version` and `Outside checks`, which only the queue sets, waits until
   the required checks pass, and the release bot merges the pull request. Only then does the next pull request get its
   turn. Two rule sets guard `main`. The rule set `main` requires every check, so nothing reaches `main` outside the
   queue. The rule set `main review` requires a review from a code owner (`.github/CODEOWNERS`); the release bot may
   skip that one rule, on a pull request only, because the approval let the pull request into the queue. A
   failed check, or a push to the branch, ends the turn; the pull request needs a new approval. The queue never runs
   code from the pull request. It cannot push to a fork, so for a pull request from a fork it pushes the approved
   commit, with its version commit, to the branch `fork/<number>` of this repository, merges a pull request from that
   branch, and closes the fork's pull request with a link to it.
6. Merging tags the commit `v<version>`, and the tag creates the GitHub release. Releases run one at a time, in the order
   of their tags. A release that fails opens an issue, and is run again by hand: Actions, Release, Run workflow, or
   `gh workflow run release.yml -f tag=v<version>`.

A pull request from Dependabot needs no scope line and no change log. It counts as a revision, its one change log
item is `Internal:` and its title. It is approved as internal work.
