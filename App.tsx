import { useEffect, useState } from 'react';
import * as DevClient from 'expo-dev-client';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { needsReconnect } from './src/settingsChange';
import { SetupScreen } from './src/SetupScreen';
import { TerminalScreen } from './src/TerminalScreen';
import { loadSettings, type Settings } from './src/store';
import { findTerminalTheme } from './src/terminalThemes';

// 開発ビルドの歯車ボタンは右上の「設定」に重なるので隠す。開発メニューは Ctrl+D で開ける。
if (__DEV__) DevClient.setToolsButtonVisible(false);

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [editing, setEditing] = useState(false);
  // 変えると端末画面を作り直し、つなぎ直す。接続先を変えたときだけ増やす。
  const [connectionId, setConnectionId] = useState(0);

  useEffect(() => {
    void loadSettings().then((saved) => {
      setSettings(saved);
      setLoaded(true);
    });
  }, []);

  if (!loaded) return null;

  const settingsOpen = editing || !settings;

  return (
    <SafeAreaProvider>
      <StatusBar style={settingsOpen ? 'auto' : findTerminalTheme(settings.terminalThemeId).chrome.statusBar} />
      {/* 設定画面は端末画面の上に重ねる。端末画面を残しておくと、設定を開いても接続が切れない。 */}
      {settings && (
        <TerminalScreen
          key={connectionId}
          settings={settings}
          settingsOpen={settingsOpen}
          onOpenSettings={() => setEditing(true)}
        />
      )}
      {/* 初回起動だけは設定から始まる。 */}
      {settingsOpen && (
        <View style={StyleSheet.absoluteFill}>
          <SetupScreen
            initial={settings}
            onDone={(next, forgotKnownHost) => {
              if (needsReconnect(settings, next, forgotKnownHost)) setConnectionId((id) => id + 1);
              setSettings(next);
              setEditing(false);
            }}
          />
        </View>
      )}
    </SafeAreaProvider>
  );
}
