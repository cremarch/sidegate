import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createKeyboardInputFilter } from '../src/keyboardInput.ts';

const PASTE_START = [0x1b, 0x5b, 0x32, 0x30, 0x30, 0x7e];
const PASTE_END = [0x1b, 0x5b, 0x32, 0x30, 0x31, 0x7e];
const ENTER = [0x0d];

function utf8(text: string): number[] {
  return [...new TextEncoder().encode(text)];
}

function pasted(text: string): number[] {
  return [...PASTE_START, ...utf8(text), ...PASTE_END];
}

/** かたまりを順に流し、送り出されたバイト列を返す。 */
function run(...chunks: number[][]): number[][] {
  const sent: number[][] = [];
  const filter = createKeyboardInputFilter((bytes) => sent.push([...bytes]));
  for (const chunk of chunks) filter(new Uint8Array(chunk));
  return sent;
}

test('貼り付けでない入力はそのまま送る', () => {
  assert.deepEqual(run(utf8('ls'), [0x1b, 0x5b, 0x41]), [utf8('ls'), [0x1b, 0x5b, 0x41]]);
});

test('1 文字だけの貼り付けは、囲みを外して送る', () => {
  assert.deepEqual(run(pasted('a')), [utf8('a')]);
});

test('日本語や絵文字も 1 文字なら囲みを外す', () => {
  assert.deepEqual(run(pasted('é'), pasted('あ'), pasted('😀')), [utf8('é'), utf8('あ'), utf8('😀')]);
});

test('改行だけの貼り付けは Enter に読み替える', () => {
  assert.deepEqual(run(pasted('\n'), pasted('\r')), [ENTER, ENTER]);
});

test('2 文字以上の貼り付けは、囲みごとそのまま送る', () => {
  assert.deepEqual(run(pasted('ls -l'), pasted('あい')), [pasted('ls -l'), pasted('あい')]);
});

test('中身のない貼り付けは、そのまま送る', () => {
  assert.deepEqual(run(pasted('')), [pasted('')]);
});

test('囲みが分かれて届いたら、閉じるまで溜めてから送る', () => {
  const whole = pasted('あ');
  assert.deepEqual(run(whole.slice(0, 7)), []);
  assert.deepEqual(run(whole.slice(0, 7), whole.slice(7, 10), whole.slice(10)), [utf8('あ')]);
});

test('分かれて届いた複数文字の貼り付けは、1 つにまとめて送る', () => {
  const whole = pasted('echo hello');
  assert.deepEqual(run(whole.slice(0, 9), whole.slice(9)), [whole]);
});

test('貼り付けを送り終えたら、次の入力はまた普通に扱う', () => {
  assert.deepEqual(run(pasted('a'), utf8('b'), pasted('\n')), [utf8('a'), utf8('b'), ENTER]);
});
