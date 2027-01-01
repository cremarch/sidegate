import type { Settings } from './store';

/**
 * 設定の「完了」で、今の接続を捨ててつなぎ直すか。
 * 接続先とコマンドが同じなら、配色や文字サイズを変えただけなので、接続はそのまま使う。
 * 指紋の登録を消したときは、確かめ直すためにつなぎ直す。
 */
export function needsReconnect(before: Settings | null, after: Settings, forgotKnownHost: boolean): boolean {
  if (!before || forgotKnownHost) return true;
  return (
    before.host !== after.host ||
    before.port !== after.port ||
    before.username !== after.username ||
    before.command !== after.command
  );
}
