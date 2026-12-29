// The check of the examples in documents: it has to fail for a wrong one.

import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { blocksOf, checkExample } from '../shared/examples.ts';

const zips = {
  states: async (zip: string) => await Promise.resolve([{ zip, state: 'CO' }]),
};
const ASKS = "console.log(await zips.states('80203'));";

describe('checkExample()', () => {
  it.each([
    `${ASKS}\n// [{ zip: '80203', state: 'CO' }]`,
    `  ${ASKS} // [{ zip: '80203', state: 'CO' }]`,
    `${ASKS}\n// [\n//   { zip: '80203', state: 'CO' },\n// ]\nawait zips.states('80203'); // Any other comment.`,
    "import { connect } from 'x';\nconsole.log('a');\n// 'a'\nconsole.log(['b']);\n// ['b']",
  ])('passes an example that prints what it states: %s', async code => {
    await checkExample(code, { zips });
  });

  it.each([
    ['another value', `${ASKS}\n// [{ zip: '80203', state: 'WY' }]`],
    ['a value less', `${ASKS}\n// []`],
    ['no result', ASKS],
    ['a method that is not there', "await zips.state('80203');"],
    ['code that is no JavaScript', 'const = 1;'],
  ])('refuses an example with %s', async (_, code) => {
    await assert.rejects(checkExample(code, { zips }));
  });
});

describe('blocksOf()', () => {
  it('gives the code of one language, in order', () => {
    const text =
      '```ts\na\n```\n\n```sql\nb\n```\n\n```ts A title\nc\n\nd\n```\n';
    assert.deepEqual(blocksOf(text, 'ts'), ['a\n', 'c\n\nd\n']);
  });
});
