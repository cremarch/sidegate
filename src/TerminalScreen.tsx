import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, KeyboardAvoidingView, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TerminalView, type TerminalViewRef } from 'expo-libghostty';

import { base64ToBytes, bytesToBase64 } from './base64';
import { createKeyboardInputFilter } from './keyboardInput';
import { Session, type Phase } from './session';
import { DEFAULT_FONT_SIZE_PERCENT, type Settings } from './store';
import { findTerminalTheme } from './terminalThemes';
import { monoFont, terminalColors as c } from './theme';

type Props = {
  settings: Settings;
  /** 設定画面を上に重ねて開いているか。開いている間も接続は続ける。 */
  settingsOpen: boolean;
  onOpenSettings: () => void;
};

/** 文字サイズ 100% のときの大きさ。前の 10.5 ポイントでは大きかったので小さくした。 */
const BASE_FONT_SIZE = 9;

const LABELS: Record<Phase['kind'], string> = {
  connecting: '接続しています…',
  awaitingTrust: '接続先の確認',
  connected: '接続中',
  waiting: '切断(まもなく再試行)',
  stopped: '切断',
};

const DOT_COLORS: Record<Phase['kind'], string> = {
  connecting: c.pending,
  awaitingTrust: c.pending,
  connected: c.connected,
  waiting: c.pending,
  stopped: c.stopped,
};

/** 状態を表す丸。つなごうとしている間だけ、ゆっくり明滅する。 */
function StatusDot({ kind }: { kind: Phase['kind'] }) {
  const [opacity] = useState(() => new Animated.Value(1));
  const busy = kind === 'connecting' || kind === 'waiting';

  useEffect(() => {
    if (!busy) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.3, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [busy, opacity]);

  return <Animated.View style={[styles.dot, { backgroundColor: DOT_COLORS[kind], opacity }]} />;
}

export function TerminalScreen({ settings, settingsOpen, onOpenSettings }: Props) {
  const terminal = useRef<TerminalViewRef>(null);
  const session = useRef<Session | null>(null);
  const size = useRef({ cols: 80, rows: 24 });
  const [phase, setPhase] = useState<Phase>({ kind: 'connecting' });
  const [filterInput] = useState(() => createKeyboardInputFilter((bytes) => session.current?.write(bytes)));

  // 接続先を変えたときは、App がこの画面ごと作り直す。ここでは、作られたときの設定で 1 回だけつなぐ。
  // 配色や文字サイズの変更では作り直さないので、接続は切れない。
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
  }, []);

  // 設定画面を閉じたとき、切れていたら待たずにつなぎ直す。
  const wasSettingsOpen = useRef(settingsOpen);
  useEffect(() => {
    if (wasSettingsOpen.current && !settingsOpen) session.current?.retryNow();
    wasSettingsOpen.current = settingsOpen;
  }, [settingsOpen]);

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

  const theme = findTerminalTheme(settings.terminalThemeId);
  const chrome = theme.chrome;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: chrome.background }]} edges={['top', 'left', 'right']}>
      <View style={styles.bar}>
        <StatusDot kind={phase.kind} />
        <Text style={[styles.status, { color: chrome.text }]} numberOfLines={1} testID="status">
          {LABELS[phase.kind]}
          <Text style={[styles.host, { color: chrome.muted }]}>
            {'  '}
            {settings.host}
          </Text>
        </Text>
        <Pressable
          onPress={onOpenSettings}
          hitSlop={8}
          testID="open-settings"
          style={({ pressed }) => [styles.chip, { backgroundColor: chrome.chip }, pressed && styles.pressed]}
        >
          <Text style={[styles.chipText, { color: chrome.text }]}>設定</Text>
        </Pressable>
      </View>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <TerminalView
          ref={terminal}
          style={styles.fill}
          fontSize={fontSize}
          theme={theme.terminal}
          showsAccessoryBar={settings.showsAccessoryBar ?? true}
          onInput={onInput}
          onResize={onResize}
        />
        {phase.kind === 'awaitingTrust' && (
          <View style={styles.overlay} pointerEvents="box-none">
            <View style={styles.banner} testID="trust-prompt">
              <Text style={styles.bannerTitle}>初めての接続先です</Text>
              <Text style={styles.bannerReason}>Mac 側で表示した指紋と同じことを確認してください。</Text>
              <View style={styles.fingerprintBox}>
                <Text style={styles.fingerprintHost}>{settings.host}</Text>
                <Text style={styles.fingerprint} selectable>
                  {phase.hostKey.algorithm}
                  {'\n'}
                  {phase.hostKey.fingerprint}
                </Text>
              </View>
              <Pressable
                style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
                onPress={() => session.current?.acceptTrust()}
                testID="trust-accept"
              >
                <Text style={styles.primaryText}>信頼して接続</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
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
              <View style={styles.bannerHeading}>
                <StatusDot kind={phase.kind} />
                <Text style={styles.bannerTitle}>
                  {phase.kind === 'waiting' ? 'まもなく再試行します' : '接続していません'}
                </Text>
              </View>
              <Text style={styles.bannerReason}>{phase.reason}</Text>
              <Pressable
                style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
                onPress={() => session.current?.retryNow()}
                testID="retry"
              >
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
  root: { flex: 1, backgroundColor: c.background },
  fill: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 10,
    paddingVertical: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  status: { flex: 1, color: c.text, fontSize: 13, fontWeight: '500' },
  host: { color: c.muted, fontWeight: '400' },
  chip: { backgroundColor: c.chip, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  chipText: { color: c.text, fontSize: 14 },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '20%',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  // 切断の案内は下に出す。コマンドが残したメッセージは画面の上のほうにあるので、隠さない。
  overlayBottom: { top: undefined, bottom: 20 },
  banner: {
    width: '100%',
    maxWidth: 420,
    padding: 18,
    borderRadius: 16,
    backgroundColor: c.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.cardBorder,
    gap: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
  },
  bannerHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bannerTitle: { fontSize: 16, fontWeight: '600', color: '#ffffff' },
  bannerReason: { fontSize: 13, lineHeight: 19, color: c.text },
  fingerprintBox: { backgroundColor: c.inset, borderRadius: 10, padding: 12, gap: 4 },
  fingerprintHost: { fontSize: 13, fontWeight: '600', color: '#ffffff' },
  fingerprint: { fontFamily: monoFont, fontSize: 12, lineHeight: 18, color: c.connected },
  primary: {
    backgroundColor: c.connected,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryText: { color: c.background, fontSize: 15, fontWeight: '700' },
  secondary: { borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  secondaryText: { color: c.text, fontSize: 15 },
  pressed: { opacity: 0.6 },
});
