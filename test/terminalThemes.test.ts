import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_TERMINAL_THEME_ID, TERMINAL_THEMES, findTerminalTheme } from '../src/terminalThemes.ts';

test('保存した id の配色を返す', () => {
  assert.equal(findTerminalTheme('paper').id, 'paper');
});

test('id がない古い設定は、既定の配色で開く', () => {
  assert.equal(findTerminalTheme(undefined).id, DEFAULT_TERMINAL_THEME_ID);
});

test('知らない id は、既定の配色で開く', () => {
  assert.equal(findTerminalTheme('removed-theme').id, DEFAULT_TERMINAL_THEME_ID);
});

test('配色の id は重ならない', () => {
  const ids = TERMINAL_THEMES.map((theme) => theme.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('上の帯の背景は、端末の背景とそろえる', () => {
  for (const theme of TERMINAL_THEMES) {
    assert.equal(theme.chrome.background, theme.terminal.background, theme.id);
  }
});

test('ANSI の色を変える配色は、16 色すべてを決める', () => {
  for (const theme of TERMINAL_THEMES) {
    const palette = theme.terminal.palette;
    if (!palette) continue;
    assert.equal(palette.length, 16, theme.id);
    for (const color of palette) assert.match(color ?? '', /^#[0-9a-f]{6}$/, theme.id);
  }
});
