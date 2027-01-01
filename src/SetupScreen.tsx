import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';

import { toPlainText } from './plainText';
import {
  DEFAULT_FONT_SIZE_PERCENT,
  FONT_SIZE_PERCENT_STEP,
  MAX_FONT_SIZE_PERCENT,
  MIN_FONT_SIZE_PERCENT,
  forgetKnownHost,
  loadKnownHost,
  loadPublicKey,
  regeneratePrivateKey,
  saveSettings,
  type KnownHost,
  type Settings,
} from './store';
import {
  DEFAULT_TERMINAL_THEME_ID,
  TERMINAL_THEMES,
  findTerminalTheme,
  type TerminalThemeOption,
} from './terminalThemes';
import { monoFont, usePalette, type Palette } from './theme';

type Props = {
  initial: Settings | null;
  /** forgotKnownHost: この画面で指紋の登録を消したか (接続先を変えて消えた場合も含む)。 */
  onDone: (settings: Settings, forgotKnownHost: boolean) => void;
};

export function SetupScreen({ initial, onDone }: Props) {
  const palette = usePalette();
  const styles = createStyles(palette);
  const [host, setHost] = useState(initial?.host ?? '');
  const [port, setPort] = useState(String(initial?.port ?? 22));
  const [username, setUsername] = useState(initial?.username ?? '');
  const [command, setCommand] = useState(initial?.command ?? 'herdr');
  const [fontSizePercent, setFontSizePercent] = useState(initial?.fontSizePercent ?? DEFAULT_FONT_SIZE_PERCENT);
  const [terminalThemeId, setTerminalThemeId] = useState(
    () => findTerminalTheme(initial?.terminalThemeId ?? DEFAULT_TERMINAL_THEME_ID).id,
  );
  const [showsAccessoryBar, setShowsAccessoryBar] = useState(initial?.showsAccessoryBar ?? true);
  const [forgotKnownHost, setForgotKnownHost] = useState(false);
  const [publicKey, setPublicKey] = useState('');
  const [knownHost, setKnownHost] = useState<KnownHost | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void loadPublicKey().then(setPublicKey);
    void loadKnownHost().then(setKnownHost);
  }, []);

  // 押しても見た目が変わらないと、コピーできたのか分からない。
  const copyPublicKey = async () => {
    try {
      if (!(await Clipboard.setStringAsync(publicKey))) throw new Error('クリップボードに書き込めませんでした');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      Alert.alert('コピーできませんでした', error instanceof Error ? error.message : String(error));
    }
  };

  const changeFontSize = (delta: number) =>
    setFontSizePercent((current) => Math.min(MAX_FONT_SIZE_PERCENT, Math.max(MIN_FONT_SIZE_PERCENT, current + delta)));

  const done = async () => {
    const portNumber = Number(port);
    if (!host.trim() || !username.trim() || !Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
      Alert.alert('入力を確認してください', 'ホスト、ユーザー、ポート(1〜65535)が必要です。');
      return;
    }
    const settings: Settings = {
      host: host.trim(),
      port: portNumber,
      username: username.trim(),
      command,
      fontSizePercent,
      terminalThemeId,
      showsAccessoryBar,
    };
    // 接続先を変えたら、前の接続先の指紋は使えない。
    const targetChanged = initial && (initial.host !== settings.host || initial.port !== settings.port);
    if (targetChanged) await forgetKnownHost();
    await saveSettings(settings);
    onDone(settings, forgotKnownHost || !!targetChanged);
  };

  const regenerate = () => {
    Alert.alert('鍵を作り直しますか', '今の鍵では接続できなくなります。新しい公開鍵を Mac に登録し直してください。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '作り直す',
        style: 'destructive',
        onPress: async () => {
          await regeneratePrivateKey();
          setPublicKey(await loadPublicKey());
        },
      },
    ]);
  };

  // 入力欄の共通の設定。暗いモードではキーボードも暗くする。
  const inputProps: TextInputProps = {
    placeholderTextColor: palette.placeholder,
    keyboardAppearance: palette.scheme,
    selectionColor: palette.tint,
  };

  const atMin = fontSizePercent <= MIN_FONT_SIZE_PERCENT;
  const atMax = fontSizePercent >= MAX_FONT_SIZE_PERCENT;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>設定</Text>
        <Pressable testID="done" style={styles.doneButton} onPress={done} hitSlop={8}>
          {({ pressed }) => <Text style={[styles.doneText, pressed && styles.pressed]}>完了</Text>}
        </Pressable>
      </View>

      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          <Section title="接続先" styles={styles}>
            <Row label="ホスト" styles={styles}>
              <TextInput
                {...inputProps}
                style={styles.input}
                testID="host"
                value={host}
                onChangeText={setHost}
                placeholder="mac.example.ts.net"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
            </Row>
            <Row label="ポート" styles={styles}>
              <TextInput
                {...inputProps}
                style={styles.input}
                testID="port"
                value={port}
                onChangeText={setPort}
                placeholder="22"
                keyboardType="number-pad"
              />
            </Row>
            <Row label="ユーザー" styles={styles} last>
              <TextInput
                {...inputProps}
                style={styles.input}
                testID="username"
                value={username}
                onChangeText={setUsername}
                placeholder="user"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </Row>
          </Section>

          <Section title="接続後に実行するコマンド" footer="空欄ならログインシェルを開く" styles={styles}>
            <View style={styles.row}>
              <TextInput
                {...inputProps}
                style={[styles.input, styles.inputFull, styles.mono]}
                testID="command"
                value={command}
                onChangeText={(text) => setCommand(toPlainText(text))}
                placeholder="herdr"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </Section>

          <Section title="文字サイズ" footer="端末の画面では、ピンチで一時的に拡大と縮小もできる" styles={styles}>
            <View style={[styles.row, styles.stepper]}>
              <Pressable
                testID="font-size-down"
                style={({ pressed }) => [styles.stepperButton, pressed && styles.pressed]}
                onPress={() => changeFontSize(-FONT_SIZE_PERCENT_STEP)}
                disabled={atMin}
                hitSlop={6}
              >
                <Text style={[styles.stepperSign, atMin && styles.disabled]}>−</Text>
              </Pressable>
              <Text style={styles.stepperValue} testID="font-size">
                {fontSizePercent}%
              </Text>
              <Pressable
                testID="font-size-up"
                style={({ pressed }) => [styles.stepperButton, pressed && styles.pressed]}
                onPress={() => changeFontSize(FONT_SIZE_PERCENT_STEP)}
                disabled={atMax}
                hitSlop={6}
              >
                <Text style={[styles.stepperSign, atMax && styles.disabled]}>＋</Text>
              </Pressable>
            </View>
          </Section>

          <Section title="端末の配色" styles={styles}>
            {TERMINAL_THEMES.map((theme, index) => (
              <ThemeRow
                key={theme.id}
                theme={theme}
                selected={theme.id === terminalThemeId}
                last={index === TERMINAL_THEMES.length - 1}
                onPress={() => setTerminalThemeId(theme.id)}
                styles={styles}
              />
            ))}
          </Section>

          <Section
            footer="Esc / Tab / Ctrl / Alt / 矢印 / 記号 / 貼り付けの帯。消すと、外付けキーボードがないときにこれらのキーを打てない"
            styles={styles}
          >
            <View style={[styles.row, styles.labeledRow]}>
              <Text style={styles.themeLabel}>補助キーバーを出す</Text>
              <Switch
                testID="shows-accessory-bar"
                value={showsAccessoryBar}
                onValueChange={setShowsAccessoryBar}
                trackColor={{ true: palette.tint }}
              />
            </View>
          </Section>

          <Section
            title="このアプリの鍵"
            footer="コピーした公開鍵を Mac の ~/.ssh/authorized_keys に追加する"
            styles={styles}
          >
            <View style={[styles.row, styles.separated]}>
              <Text style={[styles.mono, styles.keyText]} numberOfLines={3} selectable>
                {publicKey || '生成しています…'}
              </Text>
            </View>
            <ActionRow
              testID="copy-public-key"
              label={copied ? '✓ コピーしました' : '公開鍵をコピー'}
              onPress={copyPublicKey}
              disabled={!publicKey}
              styles={styles}
            />
          </Section>

          <Section
            title="接続先の確認"
            footer="Mac で ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub を実行すると、照合する指紋が表示される"
            styles={styles}
          >
            <View style={[styles.row, knownHost && styles.separated]}>
              {knownHost ? (
                <View style={styles.fingerprintBlock}>
                  <Text style={styles.badge}>登録済み</Text>
                  <Text style={[styles.mono, styles.keyText]} numberOfLines={1} selectable>
                    {knownHost.fingerprint}
                  </Text>
                </View>
              ) : (
                <Text style={styles.placeholderText}>未登録(初回接続時に確認します)</Text>
              )}
            </View>
            {knownHost && (
              <ActionRow
                testID="forget-known-host"
                label="登録を消す"
                tone="danger"
                onPress={async () => {
                  await forgetKnownHost();
                  setKnownHost(null);
                  setForgotKnownHost(true);
                }}
                styles={styles}
              />
            )}
          </Section>

          <Section styles={styles}>
            <ActionRow label="鍵を作り直す" tone="danger" onPress={regenerate} styles={styles} />
          </Section>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type Styles = ReturnType<typeof createStyles>;

/** 見出しと注記のついた、角の丸いまとまり。iOS の設定アプリと同じ形。 */
function Section({
  title,
  footer,
  styles,
  children,
}: {
  title?: string;
  footer?: string;
  styles: Styles;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      {title && <Text style={styles.sectionTitle}>{title}</Text>}
      <View style={styles.card}>{children}</View>
      {footer && <Text style={styles.footer}>{footer}</Text>}
    </View>
  );
}

/** 左に項目名、右に入力欄を置く 1 行。 */
function Row({
  label,
  last,
  styles,
  children,
}: {
  label: string;
  last?: boolean;
  styles: Styles;
  children: ReactNode;
}) {
  return (
    <View style={[styles.row, styles.labeledRow, !last && styles.separated]}>
      <Text style={styles.rowLabel}>{label}</Text>
      {children}
    </View>
  );
}

/** 配色を選ぶ 1 行。左の見本に、その配色の背景と文字と ANSI の色を出す。 */
function ThemeRow({
  theme,
  selected,
  last,
  onPress,
  styles,
}: {
  theme: TerminalThemeOption;
  selected: boolean;
  last: boolean;
  onPress: () => void;
  styles: Styles;
}) {
  const { background, foreground, palette } = theme.terminal;
  const swatches = palette ? [1, 2, 3, 4, 5, 6].map((i) => palette[i] ?? foreground) : [];
  return (
    <Pressable
      testID={`terminal-theme-${theme.id}`}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, styles.labeledRow, !last && styles.separated, pressed && styles.rowPressed]}
    >
      <View style={[styles.themePreview, { backgroundColor: background }]}>
        <Text style={[styles.themePreviewText, { color: foreground }]}>$_</Text>
        {swatches.map((color, i) => (
          <View key={i} style={[styles.themeSwatch, { backgroundColor: color }]} />
        ))}
      </View>
      <Text style={styles.themeLabel}>{theme.label}</Text>
      {selected && <Text style={styles.check}>✓</Text>}
    </Pressable>
  );
}

/** 押すと何かが起きる 1 行。文字の色で、普通の操作か取り消せない操作かを分ける。 */
function ActionRow({
  label,
  onPress,
  disabled,
  tone = 'tint',
  testID,
  styles,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'tint' | 'danger';
  testID?: string;
  styles: Styles;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.row, styles.actionRow, pressed && styles.rowPressed]}
    >
      <Text style={[tone === 'danger' ? styles.dangerText : styles.actionText, disabled && styles.disabled]}>
        {label}
      </Text>
    </Pressable>
  );
}

function createStyles(p: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: p.background },
    fill: { flex: 1 },
    header: {
      height: 48,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 16,
    },
    title: { fontSize: 17, fontWeight: '600', color: p.text },
    doneButton: { position: 'absolute', right: 16, top: 0, bottom: 0, justifyContent: 'center' },
    doneText: { fontSize: 17, fontWeight: '600', color: p.tint },
    content: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 48,
      gap: 28,
      maxWidth: 560,
      width: '100%',
      alignSelf: 'center',
    },
    section: { gap: 6 },
    sectionTitle: {
      fontSize: 13,
      color: p.secondaryText,
      marginLeft: 16,
    },
    footer: { fontSize: 12, lineHeight: 17, color: p.secondaryText, marginHorizontal: 16 },
    card: { backgroundColor: p.card, borderRadius: 12, overflow: 'hidden' },
    row: { minHeight: 46, paddingHorizontal: 16, paddingVertical: 11, justifyContent: 'center' },
    separated: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.separator },
    labeledRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowLabel: { fontSize: 16, color: p.text, width: 76 },
    input: { flex: 1, fontSize: 16, color: p.text, padding: 0, textAlign: 'right' },
    inputFull: { textAlign: 'left' },
    mono: { fontFamily: monoFont },
    keyText: { fontSize: 12, lineHeight: 18, color: p.secondaryText },
    placeholderText: { fontSize: 15, color: p.secondaryText },
    fingerprintBlock: { gap: 4 },
    badge: { fontSize: 12, fontWeight: '600', color: p.tint },
    stepper: { flexDirection: 'row', alignItems: 'center' },
    stepperButton: {
      width: 44,
      height: 32,
      borderRadius: 8,
      backgroundColor: p.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepperSign: { fontSize: 18, color: p.text },
    stepperValue: {
      flex: 1,
      fontSize: 17,
      fontWeight: '600',
      color: p.text,
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
    },
    themePreview: {
      width: 96,
      height: 28,
      borderRadius: 6,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.separator,
    },
    themePreviewText: { fontFamily: monoFont, fontSize: 12, marginRight: 3 },
    themeSwatch: { width: 7, height: 7, borderRadius: 3.5 },
    themeLabel: { flex: 1, fontSize: 16, color: p.text },
    check: { fontSize: 16, fontWeight: '600', color: p.tint },
    actionRow: { alignItems: 'center' },
    actionText: { fontSize: 16, color: p.tint },
    dangerText: { fontSize: 16, color: p.danger },
    rowPressed: { backgroundColor: p.separator },
    pressed: { opacity: 0.5 },
    disabled: { opacity: 0.35 },
  });
}
