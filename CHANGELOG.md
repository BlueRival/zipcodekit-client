# Change log

## 0.5.4 - 2027-01-01

- SECURITY.md says that version 0 is strictly for non-production use, and that all our software is used at your own risk and has no warranty.
- SECURITY.md no longer promises a time for an answer or a fix for version 0.

## 0.5.3 - 2026-12-31

- Internal: the release workflow is on version 0.0.13 of the shared workflow.

## 0.5.2 - 2026-12-31

- Documentation: the tag `standard` is also the default when the type of a ZIP code is not known.

## 0.5.1 - 2026-12-29

- The shared tests run the client example in the README, so a wrong example or result stops a release.
- The README example runs as it stands and states its results.

## 0.5.0 - 2026-12-29

- Changed: Version 0.5 in all Zipcode Kit packages, because the tables of the points have a new column for the tags. The tags themselves came with 0.4.5. Run `zipcodekit load` once before an app uses version 0.5.

## 0.4.5 - 2026-12-29

- Added: `find()` and `near()` give the `tags` of a ZIP code, a list with what is known of its type.
- Changed: Version 0.5 in all Zipcode Kit packages, because the tables of the points have a new column for the tags. Run `zipcodekit load` once before an app uses version 0.5.

## 0.4.4 - 2026-12-28

- Added: Tests with random input check the arguments, the distances and the options of the client.

## 0.4.3 - 2026-12-28

- Changed: the license is now the Apache License 2.0, which includes a patent grant. It was MIT. Versions up to 0.4.2 stay under MIT.

## 0.4.2 - 2026-12-27

- Internal: Coverage has a floor of 90 percent, and the number of tests is not recorded.

## 0.4.1 - 2026-12-27

- Internal: The tests that every `@zipcodekit/<database>` package runs cover users, lost connections, failures and exact coordinates.

## 0.4.0 - 2026-12-27

- Changed: `openClient()` is now `connect()` in every `@zipcodekit/<database>` package. This breaks code that calls `openClient()`, so every Zipcode Kit package moves to 0.4 together.

## 0.3.0 - 2026-12-26

- Added: One client interface for every database, with the code and the tests that the database packages share.
