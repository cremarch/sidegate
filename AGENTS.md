# Sidegate

iPhone / iPad 向けの小さな SSH ターミナル。概要・機能の範囲・進め方は `README.md`、画面は `docs/wireframes.drawio` を正とする。

- 回答とドキュメントは日本語で書く。
- 機能は増やさない方針。`README.md` の「入れない機能」に当たるものは、頼まれない限り実装しない。
- 対象は iOS / iPadOS のみ。Android と Web は対象外。
- コマンドは `nix develop` の中で実行する(Node.js と CocoaPods はそこで入る)。
- 作業を終える前に `npm run typecheck`(型の検査)、`npm run format:check`(整形の確認)、`npm test`(テスト)を通す。CI も同じ 3 つを実行する。
- テストは `test/` に置き、Node.js 付属の `node:test` で書く。1 本だけ動かすときは `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test test/keyboardInput.test.ts`。テストの対象は画面や SSH に触れない純粋な関数に限る。
- 整形は `npm run format`。対象は `App.tsx` `index.ts` `src` `test` だけ。
- 起動は `npm run ios`(開発ビルド。Expo Go では動かない)。シミュレータで接続までを通すには `.maestro/connect.yaml`(手順は `README.md`「シミュレータでの確認」)。画面キーボードと補助キーバーは実機でしか確かめられない。
- `ios/` は `expo prebuild` の生成物で git に入らない。チーム ID などはリポジトリに書かない。

## 構成

- 画面遷移にルーターは使わない。`App.tsx` が設定を読み、設定があれば `TerminalScreen` を出し、未設定か編集中ならその上に `SetupScreen` を重ねるだけ。下の Expo テンプレートの「Expo Router を使う」は、このリポジトリには当てはまらない。
- `src/session.ts` の `Session` が接続の状態機械(接続、ホスト鍵の確認、生存確認、指数バックオフの再接続、前面/背面)を持つ。状態は `Phase`。設計は `docs/reconnect.md`、TLA+ の仕様は `docs/reconnect/`。状態遷移を変えるときはこれらも合わせて直す。設定画面は端末画面の上に重ね、開いても接続は切らない。接続先を変えたときだけ、`App.tsx` が端末画面ごと作り直してつなぎ直す(判断は `src/settingsChange.ts`)。
- `src/TerminalScreen.tsx` は `expo-libghostty` の端末ビューと `Session` をつなぐ。キー入力は `src/keyboardInput.ts` のフィルタ、貼り付けの記号の戻しは `src/plainText.ts` を通す。
- `src/store.ts` が設定・秘密鍵・既知ホスト鍵を `expo-secure-store`(キーチェーン)に保存する。
- 色とフォントは `src/theme.ts` に集める。

以下は Expo テンプレート由来の共通ルール。

---

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
