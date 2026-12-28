import * as SecureStore from 'expo-secure-store';
import { generateKeyPair, inspectPrivateKey } from '@osuki-dev/react-native-ssh';

export type Settings = {
  host: string;
  port: number;
  username: string;
  /** 接続後に実行するコマンド。空ならログインシェルを開く。 */
  command: string;
  /** 端末の文字サイズ (%)。この項目ができる前に保存した設定にはない。 */
  fontSizePercent?: number;
  /** 端末の配色の id。この項目ができる前に保存した設定にはない。 */
  terminalThemeId?: string;
  /** 画面キーボードの上に補助キーバーを出すか。この項目ができる前に保存した設定にはなく、そのときは出す。 */
  showsAccessoryBar?: boolean;
};

export const DEFAULT_FONT_SIZE_PERCENT = 100;
export const MIN_FONT_SIZE_PERCENT = 50;
export const MAX_FONT_SIZE_PERCENT = 200;
export const FONT_SIZE_PERCENT_STEP = 10;

export type KnownHost = {
  algorithm: string;
  fingerprint: string;
};

const SETTINGS_KEY = 'settings';
const PRIVATE_KEY_KEY = 'privateKey';
const KNOWN_HOST_KEY = 'knownHost';

export async function loadSettings(): Promise<Settings | null> {
  const raw = await SecureStore.getItemAsync(SETTINGS_KEY);
  return raw ? (JSON.parse(raw) as Settings) : null;
}

export async function saveSettings(settings: Settings): Promise<void> {
  await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(settings));
}

/** 秘密鍵はキーチェーンから出さない。なければ生成して保存する。 */
export async function loadOrCreatePrivateKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(PRIVATE_KEY_KEY);
  if (existing) return existing;
  const pair = await generateKeyPair({ type: 'ed25519', comment: 'sidegate' });
  await SecureStore.setItemAsync(PRIVATE_KEY_KEY, pair.privateKey, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
  return pair.privateKey;
}

/** authorized_keys に貼る 1 行。 */
export async function loadPublicKey(): Promise<string> {
  return inspectPrivateKey(await loadOrCreatePrivateKey()).publicKey;
}

export async function regeneratePrivateKey(): Promise<void> {
  await SecureStore.deleteItemAsync(PRIVATE_KEY_KEY);
  await loadOrCreatePrivateKey();
}

export async function loadKnownHost(): Promise<KnownHost | null> {
  const raw = await SecureStore.getItemAsync(KNOWN_HOST_KEY);
  return raw ? (JSON.parse(raw) as KnownHost) : null;
}

export async function saveKnownHost(host: KnownHost): Promise<void> {
  await SecureStore.setItemAsync(KNOWN_HOST_KEY, JSON.stringify(host));
}

export async function forgetKnownHost(): Promise<void> {
  await SecureStore.deleteItemAsync(KNOWN_HOST_KEY);
}
