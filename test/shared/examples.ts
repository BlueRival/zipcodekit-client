// Runs the examples of a document as they stand, and compares what they print with the results
// that the document states. A comment after a console.log() is the value that it prints:
//
//   console.log(await zips.states('80203'));
//   // [{ state: 'CO', name: 'Colorado' }]
//
// So a wrong example, or a wrong result, fails a test in place of misleading a reader.

import assert from 'node:assert/strict';
import { compileFunction } from 'node:vm';
import { z } from 'zod';

/** What an example can use, by name. What it imports is here too: imports are left out. */
export type Names = Readonly<Record<string, object | string>>;

// What an example prints, as text: the names of an object are in the same order too.
type Value = object | string | number | boolean | undefined;
const textOf = (value: Value): string =>
  value === undefined ? 'undefined' : JSON.stringify(value, undefined, 2);

const runSchema = z.custom<
  (...values: readonly (object | string)[]) => Promise<void>
>(value => typeof value === 'function');

// The names are around the example, so it can still declare one of its own with the same name.
const compile = (code: string, names: readonly string[]) =>
  runSchema.parse(
    compileFunction(`return (async () => {\n${code}\n})();`, [...names]),
  );

const LOG = /console\.log\(/gu;
const RESULT = /console\.log\([^;]*\);(?<lines>(?:\n? *\/\/[^\n]*)+)/gu;

/** The values in the comments after each console.log(), in the order of the example. */
export async function statedIn(code: string): Promise<readonly string[]> {
  const comments = Array.from(code.matchAll(RESULT), ({ groups }) =>
    (groups?.['lines'] ?? '').replaceAll(/^ *\/\/ ?/gmu, '').trim(),
  );
  assert.equal(
    comments.length,
    Array.from(code.matchAll(LOG)).length,
    'each console.log() has its result in a comment after it',
  );
  const stated: string[] = [];
  const add = (value: Value): void => {
    stated.push(textOf(value));
  };
  for (const comment of comments) {
    await compile(`add(${comment}\n);`, ['add'])(add);
  }
  return stated;
}

/** Runs an example, and fails when it prints anything else than it states. */
export async function checkExample(code: string, names: Names): Promise<void> {
  const printed: string[] = [];
  const log = (value: Value): void => {
    printed.push(textOf(value));
  };
  const all = { ...names, console: { log } };
  const own = code.replaceAll(/^import [^;]*;$/gmu, '');
  await compile(own, Object.keys(all))(...Object.values(all));
  assert.deepEqual(printed, await statedIn(code));
}

/** The code of the blocks in a language, in the order of a document. */
export const blocksOf = (text: string, language: string): readonly string[] =>
  Array.from(
    text.matchAll(/^```(?<language>\w+)[^\n]*\n(?<code>[\s\S]*?)^```$/gmu),
  ).flatMap(({ groups }) =>
    groups?.['language'] === language ? [groups['code'] ?? ''] : [],
  );
