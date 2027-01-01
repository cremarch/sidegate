import { useColorScheme } from 'react-native';
import type { TerminalTheme } from 'expo-libghostty';

/** アイコンから取った色。墨色の端末画面と、若葉色の扉の枠。 */
export const brand = {
  ink: '#1f2430',
  leaf: '#4fbf85',
  mint: '#7fd1a0',
  mist: '#d5dce7',
};

/** 設定画面の色。iOS の明るいモードと暗いモードに合わせて切り替わる。 */
export type Palette = {
  scheme: 'light' | 'dark';
  background: string;
  card: string;
  text: string;
  secondaryText: string;
  placeholder: string;
  separator: string;
  /** 押せる文字と主ボタンの色。白地でも読めるよう、明るいモードでは濃くしてある。 */
  tint: string;
  onTint: string;
  danger: string;
};

const light: Palette = {
  scheme: 'light',
  background: '#eef1f5',
  card: '#ffffff',
  text: brand.ink,
  secondaryText: '#5c6675',
  placeholder: '#a3abb8',
  separator: '#dde2ea',
  tint: '#23845a',
  onTint: '#ffffff',
  danger: '#d23c3c',
};

const dark: Palette = {
  scheme: 'dark',
  background: '#14171f',
  card: brand.ink,
  text: '#eef1f5',
  secondaryText: '#9aa3b2',
  placeholder: '#5f6878',
  separator: '#2e3442',
  tint: brand.mint,
  onTint: '#14171f',
  danger: '#ff6b6b',
};

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

/** 端末画面の色。端末は明るいモードでも暗いままにする。 */
export const terminalColors = {
  background: brand.ink,
  text: '#c9d1dc',
  muted: '#7d8796',
  chip: 'rgba(255, 255, 255, 0.08)',
  card: '#2a3040',
  cardBorder: '#3a4152',
  inset: '#171b24',
  connected: brand.mint,
  pending: '#e6b450',
  stopped: '#6b7380',
};

/**
 * 端末の描画色。背景を上の帯とそろえて、境目を見せない。
 * ANSI の 16 色は既定のままにして、herdr や tmux の配色を崩さない。
 */
export const terminalTheme: TerminalTheme = {
  background: brand.ink,
  foreground: '#e6e9ef',
  cursorColor: brand.mint,
  selectionBackground: '#3a4a5e',
  selectionForeground: '#ffffff',
};

export const monoFont = 'Menlo';
