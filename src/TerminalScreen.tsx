import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TerminalView, type TerminalViewRef } from 'expo-libghostty';
import { connect, SshError, type SshConnection, type SshHostKey, type SshShell } from '@osuki-dev/react-native-ssh';

import { base64ToBytes, bytesToBase64 } from './base64';
import { createKeyboardInputFilter } from './keyboardInput';
import { loadKnownHost, loadOrCreatePrivateKey, saveKnownHost, type Settings } from './store';

type Status =
  | { kind: 'connecting' }
  | { kind: 'connected' }
  | { kind: 'disconnected'; reason: string };

type Props = {
  settings: Settings;
  onOpenSettings: () => void;
};

type HostKeyResult = 'trusted' | 'declined' | 'mismatch';

/** 初回は指紋を見せて承認を求め、以後は保存した指紋と一致するときだけ通す。 */
async function checkHostKey(host: string, key: SshHostKey): Promise<HostKeyResult> {
  const known = await loadKnownHost();
  if (known) return known.fingerprint === key.fingerprint ? 'trusted' : 'mismatch';
  const trusted = await new Promise<boolean>((resolve) => {
    Alert.alert(
      '初めての接続先です',
      `Mac 側で表示した指紋と同じことを確認してください。\n\n${host}\n${key.algorithm}\n${key.fingerprint}`,
      [
        { text: 'キャンセル', style: 'cancel', onPress: () => resolve(false) },
        { text: '信頼して接続', onPress: () => resolve(true) },
      ],
      { cancelable: false },
    );
  });
  if (!trusted) return 'declined';
  await saveKnownHost({ algorithm: key.algorithm, fingerprint: key.fingerprint });
  return 'trusted';
}

function describeError(error: unknown, hostKey: HostKeyResult | null): string {
  if (hostKey === 'mismatch') {
    return '接続先の指紋が登録と違います。別の機械につながっているおそれがあります。接続先を変えた覚えがあるときだけ、設定で登録を消してください';
  }
  if (hostKey === 'declined') return '接続を取りやめました';
  if (SshError.is(error, 'AUTH_FAILED')) return '認証に失敗しました。公開鍵が Mac に登録されているか確認してください';
  if (SshError.is(error, 'TIMEOUT') || SshError.is(error, 'CONNECT')) return '接続先に届きません';
  return error instanceof Error ? error.message : String(error);
}

export function TerminalScreen({ settings, onOpenSettings }: Props) {
  const terminal = useRef<TerminalViewRef>(null);
  const shell = useRef<SshShell | null>(null);
  const size = useRef({ cols: 80, rows: 24 });
  const [status, setStatus] = useState<Status>({ kind: 'connecting' });
  const [attempt, setAttempt] = useState(0);
  const [filterInput] = useState(() => createKeyboardInputFilter((bytes) => shell.current?.write(bytes)));

  useEffect(() => {
    const abort = new AbortController();
    let connection: SshConnection | null = null;
    let closed = false;
    let hostKey: HostKeyResult | null = null;
    const disconnected = (reason: string) => {
      if (closed) return;
      shell.current = null;
      setStatus({ kind: 'disconnected', reason });
    };

    setStatus({ kind: 'connecting' });
    (async () => {
      try {
        const known = await loadKnownHost();
        connection = await connect({
          host: settings.host,
          port: settings.port,
          username: settings.username,
          auth: { type: 'privateKey', privateKey: await loadOrCreatePrivateKey() },
          verifyHostKey: async (key) => {
            hostKey = await checkHostKey(settings.host, key);
            return hostKey === 'trusted';
          },
          hostKeyAlgorithms: known ? [known.algorithm] : undefined,
          onDisconnected: disconnected,
          signal: abort.signal,
        });
        const opened = await connection.openShell(
          {
            ...size.current,
            command: settings.command.trim() || undefined,
            // これがないとシェルが UTF-8 を知らず、日本語の入力が文字化けする。
            env: { LANG: 'en_US.UTF-8' },
          },
          {
            onData: (data) => {
              void terminal.current?.write(bytesToBase64(new Uint8Array(data)));
            },
            onClosed: () => disconnected('セッションが終了しました'),
          },
        );
        if (closed) return;
        shell.current = opened;
        opened.resize(size.current.cols, size.current.rows);
        setStatus({ kind: 'connected' });
      } catch (error) {
        if (!SshError.is(error, 'CANCELLED')) disconnected(describeError(error, hostKey));
      }
    })();

    return () => {
      closed = true;
      abort.abort();
      shell.current = null;
      void connection?.disconnect();
    };
  }, [settings, attempt]);

  const onInput = useCallback(
    (event: { nativeEvent: { data: string } }) => filterInput(base64ToBytes(event.nativeEvent.data)),
    [filterInput],
  );

  const onResize = useCallback((event: { nativeEvent: { cols: number; rows: number } }) => {
    size.current = { cols: event.nativeEvent.cols, rows: event.nativeEvent.rows };
    shell.current?.resize(size.current.cols, size.current.rows);
  }, []);

  const label =
    status.kind === 'connected' ? '● 接続中' : status.kind === 'connecting' ? '◌ 接続しています…' : '○ 切断';

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <View style={styles.bar}>
        <Text style={styles.status} numberOfLines={1} testID="status">
          {label} — {settings.host}
        </Text>
        <Pressable onPress={onOpenSettings} hitSlop={8} testID="open-settings">
          <Text style={styles.link}>設定</Text>
        </Pressable>
      </View>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <TerminalView ref={terminal} style={styles.fill} fontSize={13} onInput={onInput} onResize={onResize} />
        {status.kind === 'disconnected' && (
          <View style={styles.banner}>
            <Text style={styles.bannerTitle}>接続が切れました</Text>
            <Text style={styles.bannerReason}>{status.reason}</Text>
            <Pressable style={styles.primary} onPress={() => setAttempt((n) => n + 1)} testID="retry">
              <Text style={styles.primaryText}>今すぐ再試行</Text>
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1e1e1e' },
  fill: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  status: { flex: 1, color: '#d4d4d4', fontSize: 13 },
  link: { color: '#6cb0ff', fontSize: 15 },
  banner: {
    position: 'absolute',
    left: 24,
    right: 24,
    top: '30%',
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    gap: 8,
  },
  bannerTitle: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  bannerReason: { fontSize: 13, color: '#444444' },
  primary: { backgroundColor: '#1a73e8', borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  primaryText: { color: '#ffffff', fontWeight: '600' },
});
