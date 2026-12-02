import assert from 'node:assert/strict';
import { test } from 'node:test';

import { base64ToBytes, bytesToBase64 } from '../src/base64.ts';

test('バイト列を base64 にする', () => {
  assert.equal(bytesToBase64(new TextEncoder().encode('sidegate')), 'c2lkZWdhdGU=');
});

test('base64 をバイト列に戻す', () => {
  assert.deepEqual(base64ToBytes('c2lkZWdhdGU='), new TextEncoder().encode('sidegate'));
});

test('空のバイト列は空文字列になる', () => {
  assert.equal(bytesToBase64(new Uint8Array()), '');
  assert.deepEqual(base64ToBytes(''), new Uint8Array());
});

test('0〜255 のどのバイトも往復で変わらない', () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  assert.deepEqual(base64ToBytes(bytesToBase64(bytes)), bytes);
});

test('一度に変換する大きさを超えるバイト列も往復で変わらない', () => {
  const bytes = Uint8Array.from({ length: 0x8000 * 2 + 5 }, (_, i) => i % 251);
  assert.deepEqual(base64ToBytes(bytesToBase64(bytes)), bytes);
});
