# Sidegate

iPhone / iPad 向けの、小さくて操作がわかりやすい SSH ターミナル。名前は「通用門(side gate)」から。Mac に入るための小さな入口。

**アプリを開いたら、前回の続きがすぐ出る。** 操作は「開く」だけにして、タブやペイン分割などの管理は接続先の herdr / tmux に任せる。

## 画面

画面は「端末」と「設定」の 2 つだけ。

![iPhone のワイヤーフレーム](docs/wireframes-iphone.png)

![iPad のワイヤーフレーム](docs/wireframes-ipad.png)

編集元は [`docs/wireframes.drawio`](docs/wireframes.drawio)(draw.io で開く)。PNG は編集後に書き出し直す。

## 入れる機能

- 起動時とアプリ復帰時の自動接続と、`herdr` / `tmux` への自動アタッチ
- 接続先は 1 つ
- 鍵認証のみ(鍵はアプリ内で生成し、iOS のキーチェーンに保存)
- 初回接続時のホスト鍵の指紋確認
- 補助キーバー(Esc / Tab / Ctrl / 矢印)
- ピンチでの文字サイズ変更

## 入れない機能

- 複数の接続先、アプリ側のタブやペイン分割
- ファイル転送、ポート転送
- テーマ切り替え、スニペット、クラウド同期
- Android 対応

## 構成

| 役割 | 採用 |
|---|---|
| アプリ | Expo(開発ビルド)+ TypeScript |
| SSH | `@osuki-dev/react-native-ssh`(M0 で検証) |
| 端末の描画 | `expo-libghostty`(M0 で検証。駄目なら WebView + xterm.js) |
| 鍵の保管 | `expo-secure-store` |
| 接続先 | macOS のリモートログイン(sshd)。外出先からは Tailscale 経由 |

## 進め方

1. **M0 検証**: 接続先を固定で書き、実機で herdr へのアタッチ、日本語入力、リサイズ、大量出力を確認する
2. **M1 接続の土台**: 鍵の生成と保管、設定画面、ホスト鍵の確認
3. **M2 使い勝手**: 補助キーバー、自動アタッチ、復帰時の再接続
4. **M3 仕上げ**: 文字サイズ、エラー表示、アイコン

## 開発

Node.js と CocoaPods は nix の開発シェルで用意する。Xcode は別途必要。

```sh
nix develop
npm install
npm run typecheck
npm run ios        # 開発ビルドを作って実機 / シミュレータで起動
```
