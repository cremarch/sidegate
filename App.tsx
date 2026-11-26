import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SetupScreen } from './src/SetupScreen';
import { TerminalScreen } from './src/TerminalScreen';
import { loadSettings, type Settings } from './src/store';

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
          <StatusBar style="dark" />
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
