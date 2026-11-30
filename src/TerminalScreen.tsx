import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TerminalView, type TerminalViewRef } from 'expo-libghostty';

import { base64ToBytes, bytesToBase64 } from './base64';
import { createKeyboardInputFilter } from './keyboardInput';
import { Session, type Phase } from './session';
import { DEFAULT_FONT_SIZE_PERCENT, type Settings } from './store';

type Props = {
  settings: Settings;
  onOpenSettings: () => void;
};

/** 文字サイズ 100% のときの大きさ。iPhone と iPad の実機で読みやすかった値。 */
const BASE_FONT_SIZE = 10.5;

const LABELS: Record<Phase['kind'], string> = {
  connecting: '◌ 接続しています…',
  awaitingTrust: '◌ 接続先の確認',
  connected: '● 接続中',
  waiting: '○ 切断(まもなく再試行)',
  stopped: '○ 切断',
};

export function TerminalScreen({ settings, onOpenSettings }: Props) {
  const terminal = useRef<TerminalViewRef>(null);
  const session = useRef<Session | null>(null);
  const size = useRef({ cols: 80, rows: 24 });
  const [phase, setPhase] = useState<Phase>({ kind: 'connecting' });
  const [filterInput] = useState(() => createKeyboardInputFilter((bytes) => session.current?.write(bytes)));

  useEffect(() => {
    const created = new Session(settings, {
      onPhase: setPhase,
      onData: (data) => void terminal.current?.write(bytesToBase64(data)),
    });
    session.current = created;
    created.resize(size.current.cols, size.current.rows);
    created.start();

    // コントロールセンターを開くなどの一時的な中断 (inactive) は、背面とは見なさない。
    let inBackground = AppState.currentState === 'background';
    if (inBackground) created.enterBackground();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' && !inBackground) {
        inBackground = true;
        created.enterBackground();
      } else if (state === 'active' && inBackground) {
        inBackground = false;
        created.enterForeground();
      }
    });

    return () => {
      subscription.remove();
      session.current = null;
      created.dispose();
    };
  }, [settings]);

  const fontSize = (BASE_FONT_SIZE * (settings.fontSizePercent ?? DEFAULT_FONT_SIZE_PERCENT)) / 100;

  const onInput = useCallback(
    (event: { nativeEvent: { data: string } }) => filterInput(base64ToBytes(event.nativeEvent.data)),
    [filterInput],
  );

  const onResize = useCallback((event: { nativeEvent: { cols: number; rows: number } }) => {
    size.current = {
      cols: event.nativeEvent.cols,
      rows: event.nativeEvent.rows,
    };
    session.current?.resize(size.current.cols, size.current.rows);
  }, []);

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <View style={styles.bar}>
        <Text style={styles.status} numberOfLines={1} testID="status">
          {LABELS[phase.kind]} — {settings.host}
        </Text>
        <Pressable onPress={onOpenSettings} hitSlop={8} testID="open-settings">
          <Text style={styles.link}>設定</Text>
        </Pressable>
      </View>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <TerminalView ref={terminal} style={styles.fill} fontSize={fontSize} onInput={onInput} onResize={onResize} />
        {phase.kind === 'awaitingTrust' && (
          <View style={styles.overlay} pointerEvents="box-none">
            <View style={styles.banner} testID="trust-prompt">
              <Text style={styles.bannerTitle}>初めての接続先です</Text>
              <Text style={styles.bannerReason}>Mac 側で表示した指紋と同じことを確認してください。</Text>
              <Text style={styles.fingerprint} selectable>
                {settings.host}
                {'\n'}
                {phase.hostKey.algorithm}
                {'\n'}
                {phase.hostKey.fingerprint}
              </Text>
              <Pressable style={styles.primary} onPress={() => session.current?.acceptTrust()} testID="trust-accept">
                <Text style={styles.primaryText}>信頼して接続</Text>
              </Pressable>
              <Pressable
                style={styles.secondary}
                onPress={() => session.current?.declineTrust()}
                testID="trust-decline"
              >
                <Text style={styles.secondaryText}>キャンセル</Text>
              </Pressable>
            </View>
          </View>
        )}
        {(phase.kind === 'waiting' || phase.kind === 'stopped') && (
          <View style={[styles.overlay, styles.overlayBottom]} pointerEvents="box-none">
            <View style={styles.banner} testID="disconnected">
              <Text style={styles.bannerTitle}>
                {phase.kind === 'waiting' ? 'まもなく再試行します' : '接続していません'}
              </Text>
              <Text style={styles.bannerReason}>{phase.reason}</Text>
              <Pressable style={styles.primary} onPress={() => session.current?.retryNow()} testID="retry">
                <Text style={styles.primaryText}>今すぐ再試行</Text>
              </Pressable>
            </View>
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
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '20%',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  // 切断の案内は下に出す。コマンドが残したメッセージは画面の上のほうにあるので、隠さない。
  overlayBottom: { top: undefined, bottom: 24 },
  banner: {
    width: '100%',
    maxWidth: 420,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    gap: 8,
  },
  bannerTitle: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  bannerReason: { fontSize: 13, color: '#444444' },
  fingerprint: { fontFamily: 'Menlo', fontSize: 12, color: '#111111' },
  primary: {
    backgroundColor: '#1a73e8',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  primaryText: { color: '#ffffff', fontWeight: '600' },
  secondary: {
    borderWidth: 1,
    borderColor: '#777777',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryText: { color: '#111111' },
});
