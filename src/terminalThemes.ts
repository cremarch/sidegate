import type { TerminalTheme } from 'expo-libghostty';

/** 端末画面の上の帯の色。端末の背景とそろえて、境目を見せない。 */
export type TerminalChrome = {
  background: string;
  text: string;
  muted: string;
  chip: string;
  /** iOS の時計や電池の表示の色。帯の背景の上で読めるほう。 */
  statusBar: 'light' | 'dark';
};

export type TerminalThemeOption = {
  id: string;
  label: string;
  terminal: TerminalTheme;
  chrome: TerminalChrome;
};

/** ANSI の 16 色。並びは黒、赤、緑、黄、青、紫、水色、白と、その明るい版。 */
// prettier-ignore
type Ansi16 = [
  string, string, string, string, string, string, string, string,
  string, string, string, string, string, string, string, string,
];

// アイコンの墨色の地に合わせて、緑と青を若葉色と藍色に寄せる。
// prettier-ignore
const inkPalette: Ansi16 = [
  '#2a3040', '#e5707a', '#4fbf85', '#e6b450', '#6c9ee0', '#b48ce0', '#5cc4c0', '#c4dccf',
  '#5a6478', '#f08c94', '#7fd1a0', '#f0cb7a', '#8fb8f0', '#cbaaf0', '#86dad6', '#eef6f1',
];

/** 文字は若葉色を少し混ぜた白。 */
const ink: TerminalThemeOption = {
  id: 'ink',
  label: 'Ink',
  terminal: {
    background: '#1f2430',
    foreground: '#dcefe4',
    cursorColor: '#7fd1a0',
    selectionBackground: '#3a4a5e',
    selectionForeground: '#ffffff',
    palette: inkPalette,
  },
  chrome: {
    background: '#1f2430',
    text: '#c4dccf',
    muted: '#7d8796',
    chip: 'rgba(255, 255, 255, 0.08)',
    statusBar: 'light',
  },
};

// prettier-ignore
const nightPalette: Ansi16 = [
  '#15161e', '#f7768e', '#9ece6a', '#e0af68', '#7aa2f7', '#bb9af7', '#7dcfff', '#a9b1d6',
  '#414868', '#ff8fa3', '#b5e48c', '#f0c27b', '#94b6ff', '#cdb4ff', '#a0dcff', '#e6e9f5',
];

/** 文字は月明かりのような青白。 */
const night: TerminalThemeOption = {
  id: 'night',
  label: 'Night',
  terminal: {
    background: '#0f1117',
    foreground: '#c0caf5',
    cursorColor: '#94b6ff',
    selectionBackground: '#2b3350',
    selectionForeground: '#ffffff',
    palette: nightPalette,
  },
  chrome: {
    background: '#0f1117',
    text: '#aab4e0',
    muted: '#6c7388',
    chip: 'rgba(255, 255, 255, 0.07)',
    statusBar: 'light',
  },
};

// 明るい背景では、白と明るい色をそのまま使うと読めないので、濃いめに寄せる。
// prettier-ignore
const paperPalette: Ansi16 = [
  '#2c2f36', '#c0392b', '#2e7d32', '#9a6700', '#1f5fbf', '#8e44ad', '#00838f', '#8a8f98',
  '#5c6370', '#e0483a', '#3c9a41', '#b88200', '#3b78d8', '#a95cc4', '#1a9aa6', '#4a4f58',
];

/** 文字は墨汁のような、茶色がかった黒。 */
const paper: TerminalThemeOption = {
  id: 'paper',
  label: 'Paper',
  terminal: {
    background: '#f7f5ef',
    foreground: '#3a3125',
    cursorColor: '#23845a',
    selectionBackground: '#cfe3d6',
    selectionForeground: '#1f2430',
    palette: paperPalette,
  },
  chrome: { background: '#f7f5ef', text: '#3a3125', muted: '#7b808a', chip: 'rgba(0, 0, 0, 0.06)', statusBar: 'dark' },
};

// prettier-ignore
const contrastPalette: Ansi16 = [
  '#000000', '#ff5555', '#50fa7b', '#ffe55c', '#6fa8ff', '#ff79c6', '#5cf2ff', '#d0d0d0',
  '#7f7f7f', '#ff8080', '#8affa8', '#fff28a', '#9cc4ff', '#ffa3da', '#8ff7ff', '#ffffff',
];

/** 読みやすさを優先して、文字は真っ白のままにする。 */
const contrast: TerminalThemeOption = {
  id: 'contrast',
  label: 'High Contrast',
  terminal: {
    background: '#000000',
    foreground: '#ffffff',
    cursorColor: '#ffe55c',
    selectionBackground: '#ffffff',
    selectionForeground: '#000000',
    palette: contrastPalette,
  },
  chrome: {
    background: '#000000',
    text: '#ffffff',
    muted: '#a0a0a0',
    chip: 'rgba(255, 255, 255, 0.16)',
    statusBar: 'light',
  },
};

export const TERMINAL_THEMES: readonly TerminalThemeOption[] = [ink, night, paper, contrast];

export const DEFAULT_TERMINAL_THEME_ID = ink.id;

/** 保存した id が古い、または消したテーマを指していても、既定のテーマで開く。 */
export function findTerminalTheme(id: string | undefined): TerminalThemeOption {
  return TERMINAL_THEMES.find((theme) => theme.id === id) ?? ink;
}
