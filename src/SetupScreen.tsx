import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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

type Props = {
  initial: Settings | null;
  onDone: (settings: Settings) => void;
};

export function SetupScreen({ initial, onDone }: Props) {
  const [host, setHost] = useState(initial?.host ?? '');
  const [port, setPort] = useState(String(initial?.port ?? 22));
  const [username, setUsername] = useState(initial?.username ?? '');
  const [command, setCommand] = useState(initial?.command ?? 'herdr');
  const [fontSizePercent, setFontSizePercent] = useState(initial?.fontSizePercent ?? DEFAULT_FONT_SIZE_PERCENT);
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
    };
    // 接続先を変えたら、前の接続先の指紋は使えない。
    if (initial && (initial.host !== settings.host || initial.port !== settings.port)) await forgetKnownHost();
    await saveSettings(settings);
    onDone(settings);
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

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>設定</Text>

          <Text style={styles.label}>接続先</Text>
          <TextInput
            style={styles.field}
            testID="host"
            value={host}
            onChangeText={setHost}
            placeholder="ホスト(例: mac.example.ts.net)"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <TextInput
            testID="port"
            style={styles.field}
            value={port}
            onChangeText={setPort}
            placeholder="ポート"
            keyboardType="number-pad"
          />
          <TextInput
            style={styles.field}
            testID="username"
            value={username}
            onChangeText={setUsername}
            placeholder="ユーザー"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>接続後に実行するコマンド</Text>
          <TextInput
            style={styles.field}
            testID="command"
            value={command}
            onChangeText={(text) => setCommand(toPlainText(text))}
            placeholder="herdr"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text style={styles.hint}>空欄ならログインシェルを開く</Text>

          <Text style={styles.label}>文字サイズ</Text>
          <View style={styles.stepper}>
            <Pressable
              testID="font-size-down"
              style={styles.stepperButton}
              onPress={() => changeFontSize(-FONT_SIZE_PERCENT_STEP)}
              disabled={fontSizePercent <= MIN_FONT_SIZE_PERCENT}
            >
              <Text style={styles.stepperSign}>−</Text>
            </Pressable>
            <Text style={styles.stepperValue} testID="font-size">
              {fontSizePercent}%
            </Text>
            <Pressable
              testID="font-size-up"
              style={styles.stepperButton}
              onPress={() => changeFontSize(FONT_SIZE_PERCENT_STEP)}
              disabled={fontSizePercent >= MAX_FONT_SIZE_PERCENT}
            >
              <Text style={styles.stepperSign}>＋</Text>
            </Pressable>
          </View>

          <Text style={styles.label}>このアプリの鍵</Text>
          <Text style={[styles.field, styles.mono]} numberOfLines={2} selectable>
            {publicKey || '生成しています…'}
          </Text>
          <Pressable testID="copy-public-key" style={styles.button} onPress={copyPublicKey} disabled={!publicKey}>
            <Text style={styles.buttonText}>{copied ? 'コピーしました' : '公開鍵をコピー'}</Text>
          </Pressable>
          <Text style={styles.hint}>コピーした公開鍵を Mac の ~/.ssh/authorized_keys に追加する</Text>

          <Text style={styles.label}>接続先の確認</Text>
          <Text style={[styles.field, styles.mono]} numberOfLines={1}>
            {knownHost ? `${knownHost.fingerprint}(登録済み)` : '未登録(初回接続時に確認します)'}
          </Text>
          <Text style={styles.hint}>
            Mac で ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub を実行すると、照合する指紋が表示される
          </Text>
          {knownHost && (
            <Pressable
              testID="forget-known-host"
              style={styles.button}
              onPress={async () => {
                await forgetKnownHost();
                setKnownHost(null);
              }}
            >
              <Text style={styles.buttonText}>登録を消す</Text>
            </Pressable>
          )}

          <Pressable testID="done" style={styles.primary} onPress={done}>
            <Text style={styles.primaryText}>完了</Text>
          </Pressable>
          <Pressable style={styles.danger} onPress={regenerate}>
            <Text style={styles.dangerText}>鍵を作り直す</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
  fill: { flex: 1 },
  content: { padding: 16, gap: 8, maxWidth: 520, width: '100%', alignSelf: 'center' },
  title: { fontSize: 18, fontWeight: '600', textAlign: 'center', marginBottom: 4 },
  label: { fontSize: 13, fontWeight: '600', color: '#555555', marginTop: 12 },
  hint: { fontSize: 12, color: '#777777' },
  field: {
    borderWidth: 1,
    borderColor: '#bbbbbb',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111111',
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepperButton: {
    width: 56,
    borderWidth: 1,
    borderColor: '#777777',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  stepperSign: { fontSize: 18, color: '#111111' },
  stepperValue: { flex: 1, fontSize: 15, color: '#111111', textAlign: 'center' },
  mono: { fontFamily: 'Menlo', fontSize: 12 },
  button: { borderWidth: 1, borderColor: '#777777', borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  buttonText: { fontSize: 15, color: '#111111' },
  primary: { backgroundColor: '#1a73e8', borderRadius: 8, paddingVertical: 12, alignItems: 'center', marginTop: 20 },
  primaryText: { color: '#ffffff', fontSize: 15, fontWeight: '600' },
  danger: {
    borderWidth: 1,
    borderColor: '#c62828',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 20,
  },
  dangerText: { color: '#c62828', fontSize: 15 },
});
