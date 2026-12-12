import { useEffect, useState } from 'react';
import * as DevClient from 'expo-dev-client';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SetupScreen } from './src/SetupScreen';
import { TerminalScreen } from './src/TerminalScreen';
import { loadSettings, type Settings } from './src/store';

// 開発ビルドの歯車ボタンは右上の「設定」に重なるので隠す。開発メニューは Ctrl+D で開ける。
if (__DEV__) DevClient.setToolsButtonVisible(false);

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    void loadSettings().then((saved) => {
      setSettings(saved);
      setLoaded(true);
    });
  }, []);

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      {/* 初回起動だけは設定から始まる。 */}
      {editing || !settings ? (
        <>
          <StatusBar style="auto" />
          <SetupScreen
            initial={settings}
            onDone={(next) => {
              setSettings(next);
              setEditing(false);
            }}
          />
        </>
      ) : (
        <>
          <StatusBar style="light" />
          <TerminalScreen settings={settings} onOpenSettings={() => setEditing(true)} />
        </>
      )}
    </SafeAreaProvider>
  );
}
