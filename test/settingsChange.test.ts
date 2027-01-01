import assert from 'node:assert/strict';
import { test } from 'node:test';

import { needsReconnect } from '../src/settingsChange.ts';
import type { Settings } from '../src/store.ts';

const base: Settings = { host: 'mac.example.ts.net', port: 22, username: 'user', command: 'herdr' };

test('初回の設定では、つなぐ', () => {
  assert.equal(needsReconnect(null, base, false), true);
});

test('見た目の設定だけを変えたときは、つなぎ直さない', () => {
  const after: Settings = { ...base, fontSizePercent: 120, terminalThemeId: 'paper', showsAccessoryBar: false };
  assert.equal(needsReconnect(base, after, false), false);
});

test('接続先、ポート、ユーザー、コマンドのどれかを変えたら、つなぎ直す', () => {
  assert.equal(needsReconnect(base, { ...base, host: 'other.example.ts.net' }, false), true);
  assert.equal(needsReconnect(base, { ...base, port: 2222 }, false), true);
  assert.equal(needsReconnect(base, { ...base, username: 'admin' }, false), true);
  assert.equal(needsReconnect(base, { ...base, command: 'tmux' }, false), true);
});

test('指紋の登録を消したら、設定が同じでもつなぎ直す', () => {
  assert.equal(needsReconnect(base, { ...base }, true), true);
});
