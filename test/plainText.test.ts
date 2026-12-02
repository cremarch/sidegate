import assert from 'node:assert/strict';
import { test } from 'node:test';

import { toPlainText } from '../src/plainText.ts';

test('スマート句読点が置き換えた -- を元に戻す', () => {
  assert.equal(toPlainText('herdr —session sidegate'), 'herdr --session sidegate');
});

test('短いダッシュはハイフン 1 つに戻す', () => {
  assert.equal(toPlainText('ls –l'), 'ls -l');
});

test('曲がった引用符をまっすぐな引用符に戻す', () => {
  assert.equal(toPlainText('echo ‘a’ “b”'), 'echo \'a\' "b"');
});

test('三点リーダーをピリオド 3 つに戻す', () => {
  assert.equal(toPlainText('cd …'), 'cd ...');
});

test('同じ記号が何度出てきてもすべて戻す', () => {
  assert.equal(toPlainText('a —x —y'), 'a --x --y');
});

test('置き換え対象でない文字はそのまま残す', () => {
  const text = 'tmux new -A -s main # 日本語のコメント';
  assert.equal(toPlainText(text), text);
});
