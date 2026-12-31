# zipcodekit-client

<img src="https://bluerival.com/oss/zipcodekit/_assets/_mascot/icon_center_300.png" alt="The Zipcode Kit homing pigeon" width="180" align="right">

[![CI](https://github.com/BlueRival/zipcodekit-client/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/BlueRival/zipcodekit-client/actions/workflows/release.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/BlueRival/zipcodekit-client/badge)](https://scorecard.dev/viewer/?uri=github.com/BlueRival/zipcodekit-client)
[![codecov](https://codecov.io/gh/BlueRival/zipcodekit-client/graph/badge.svg)](https://codecov.io/gh/BlueRival/zipcodekit-client)

**The client interface of [Zipcode Kit](https://bluerival.com/oss/zipcodekit): one set of methods to look up US ZIP
codes, the same for every database.**

You don't install this. Your app gets the client from the package for its database, such as `@zipcodekit/postgres`.
This repository holds the code those packages share, for the people who work on them.

<br clear="right">

## How it is used

```ts
import { connect } from '@zipcodekit/postgres';

const url = 'postgres://user:password@localhost:5432/mydatabase';
const zips = await connect({ url });

try {
  console.log(await zips.find('80203'));
  // {
  //   zip: '80203',
  //   lon: -104.982764,
  //   lat: 39.731419,
  //   landM2: 2830222,
  //   waterM2: 0,
  //   tags: ['standard'],
  // }

  const counties = await zips.counties('80203');
  console.log(counties.map(({ name, state }) => `${name}, ${state}`));
  // ['Denver County, CO']
} finally {
  await zips.close();
}
```

To change databases, change the package name in the import and the address. The rest of the app stays the same.

## Methods

| Method                              | Answers                                                | Needs        |
| ----------------------------------- | ------------------------------------------------------ | ------------ |
| `find(zip)`                         | Where a ZIP code is, how large it is, and its tags     | `points`     |
| `near(place, kilometers)`           | The ZIP codes near a place, the nearest first          | `points`     |
| `distance(from, to)`                | The kilometers between two ZIP codes                   | `points`     |
| `states(zip)`, `inState(state)`     | The states of a ZIP code, and the ZIP codes of a state | `states`     |
| `counties(zip)`, `inCounty(county)` | The same for counties                                  | `counties`   |
| `containing(place)`                 | The ZIP code whose area holds a place                  | `boundaries` |
| `boundary(zip)`                     | The area of a ZIP code, as GeoJSON                     | `boundaries` |
| `loaded()`                          | The parts in the database, with the year of each       | nothing      |
| `close()`                           | Ends the connections                                   | nothing      |

A method whose part is not in the database rejects with a `ClientError` whose code is `not_loaded`. Its message has the
command that loads the part.

## Tags

`find()` and `near()` give the `tags` of a ZIP code, a list with its type:

| Tags                                         | The ZIP code is for                             |
| -------------------------------------------- | ----------------------------------------------- |
| `standard`                                   | Homes and businesses on streets                 |
| `po-box`                                     | PO boxes only                                   |
| `single-organization`                        | One organization, such as a company or a school |
| `military`, and one of `apo`, `fpo` or `dpo` | Army and Air Force, Navy, or embassy mail       |

`standard` is also the default when the type is not known. Data that `zipcodekit` 0.5.3 or older loaded has an empty
list there. A ZIP code without an area has 0 for `landM2` and `waterM2`.

## Versions

Every `@zipcodekit/<database>` package, `zipcodekit` and this repository have the same major and minor version, so any two
database packages of one line can take each other's place. An app may be older than the `zipcodekit` that loaded its data,
within one major version. All of them stay at version 0 for now, where a new minor version can change existing code.

## Contribute

[CONTRIBUTING.md](https://github.com/BlueRival/zipcodekit-client/blob/main/CONTRIBUTING.md) says how to build, test and open a pull request.

## Security

Report a vulnerability privately, as [SECURITY.md](https://github.com/BlueRival/zipcodekit-client/blob/main/SECURITY.md) says.

## License

Apache License 2.0. If you need a different license, write to oss@bluerival.com and we will discuss the details.

See [LICENSE](https://github.com/BlueRival/zipcodekit-client/blob/main/LICENSE) and [NOTICE](https://github.com/BlueRival/zipcodekit-client/blob/main/NOTICE). Versions up to 0.4.2 keep the MIT license they were released under.
