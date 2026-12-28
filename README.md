# Sidegate

<img src="assets/icon.png" alt="Sidegate のアイコン" width="96">

iPhone / iPad 向けの、小さくて操作がわかりやすい SSH ターミナル。名前は「通用門(side gate)」から。Mac に入るための小さな入口。

**アプリを開いたら、前回の続きがすぐ出る。** 操作は「開く」だけにして、タブやペイン分割などの管理は接続先の herdr / tmux に任せる。

## 画面

画面は「端末」と「設定」の 2 つだけ。

![iPhone のワイヤーフレーム](docs/wireframes-iphone.png)

![iPad のワイヤーフレーム](docs/wireframes-ipad.png)

編集元は [`docs/wireframes.drawio`](docs/wireframes.drawio)(draw.io で開く)。PNG は編集後に書き出し直す。ワイヤーフレームは最初の設計時のもので、あとから足した項目(設定画面の文字サイズなど)は入っていない。

## 入れる機能

- 起動時の自動接続と、接続後のコマンド(`herdr` / `tmux` など)の自動実行
- 切れたときの自動再接続。アプリに戻るたびに接続を確かめ、切れていればつなぎ直す。回線が切れたときは 1 → 2 → 4 … 30 秒の間隔で試し直す。設計は [docs/reconnect.md](docs/reconnect.md)
- 接続先は 1 つ
- 鍵認証のみ(鍵はアプリ内で生成し、iOS のキーチェーンに保存)
- 初回接続時のホスト鍵の指紋確認
- 補助キーバー(Esc / Tab / Ctrl / Alt / 矢印 / 記号 / 貼り付け)。`expo-libghostty` が画面キーボードの上に出す帯をそのまま使う。Ctrl と Alt は、押すと次の 1 打鍵にだけ効く。外付けキーボードを使うときのために、設定画面で消せる
- 文字サイズ。設定画面で 50%〜200% を選ぶ(100% は 9 ポイント)。ピンチでの一時的な拡大と縮小もできる
- 端末の配色。設定画面で、内蔵の数個(Ink、Night、Paper、High Contrast)から選ぶ。設定画面の色は iOS の明るいモードと暗いモードに従う
- コマンドが終わったときの案内。終了コードを出し、コマンドが残したメッセージを隠さない
- 明るいモード、暗いモード、色合いを変えるモードに合わせたアイコン

## 入れない機能

- 複数の接続先、アプリ側のタブやペイン分割
- ファイル転送、ポート転送
- 配色を 1 色ずつ決める機能、スニペット、クラウド同期
- Android 対応

## 構成

| 役割 | 採用 |
|---|---|
| アプリ | Expo(開発ビルド)+ TypeScript |
| SSH | `@osuki-dev/react-native-ssh` |
| 端末の描画 | `expo-libghostty` |
| 鍵の保管 | `expo-secure-store` |
| 接続先 | macOS のリモートログイン(sshd)。外出先からは Tailscale 経由 |

## 進め方

段階は M0 から順に進めている(M は milestone の略で、区切りの番号)。

1. **M0 検証**(済み): 使う部品の組み合わせで端末が成立するかを確かめる。シミュレータの iPhone と iPad から SSH でつなぎ、herdr の表示、日本語入力、画面サイズの通知を確認した
2. **M1 接続の土台**(済み): 鍵の生成と保管、設定画面、ホスト鍵の確認
3. **M2 使い勝手**(済み): 補助キーバー、接続後のコマンドの自動実行、復帰時の再接続
4. **M3 仕上げ**(済み): 文字サイズ、エラー表示、アイコン
5. **M4 配布**(済み): TestFlight で、ケーブルなしで実機に入れられるようにする。内部テストで配ったビルドを、TestFlight アプリから実機に入れて動くことを確かめた

実機は iPhone 13 と iPad Air(第 4 世代)で確認している。確認したのは、接続、日本語入力、背面からの復帰、回線切断からの再接続、herdr の表示と操作、2 台を同じ herdr セッションに同時につないだときの画面サイズ、横向きでの表示、長く開いたままにしたときの電池の減り方(5 秒ごとに生存確認を送っているが、問題になる減り方はしなかった)。

## サポート

不具合の報告や質問は [GitHub の Issues](https://github.com/cremarch/sidegate/issues) で受け付ける。プライバシーポリシーは [PRIVACY.md](PRIVACY.md)。

## ライセンス

[MIT](LICENSE)

## Mac 側の準備

1. システム設定の「一般」→「共有」で、リモートログインを入にする。
2. Sidegate の設定画面で公開鍵をコピーして、Mac の `~/.ssh/authorized_keys` に 1 行足す。接続元を絞るなら、行の先頭に `from="100.64.0.0/10"`(Tailscale の範囲)などを付ける。
3. Sidegate の設定画面で、ホスト、ポート、ユーザーを入れる。初回の接続では指紋を確かめる。Mac で `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` を実行すると、照合する指紋が出る。

接続後のコマンドに `herdr --session sidegate` のように名前つきのセッションを指定すると、Mac で普段使っているセッションと分けられる。

回線が突然切れると、Mac 側に古い接続が残ることがある。`sshd_config` に次を足すと、応答のない接続を 45 秒ほどで閉じる。

```
ClientAliveInterval 15
ClientAliveCountMax 3
```

## 開発

Node.js と CocoaPods は nix の開発シェルで用意する。Xcode は別途必要。

`expo-libghostty` には、補助キーバーを消す設定(`showsAccessoryBar`)を足す差分を `patches/` に置いている。`npm install` のあとに `patch-package` が当てる。`expo-libghostty` を上げるときは、差分が当たるかを確かめ、取り込まれていれば差分を消す。

```sh
nix develop
npm install
npm run ios        # 開発ビルドを作って実機 / シミュレータで起動
```

### 確認

```sh
npm run typecheck      # 型の検査
npm run format:check   # 整形の確認(直すときは npm run format)
npm test               # テスト
```

テストは `test/` にあり、Node.js に付属のテスト機能で動かす(追加のライブラリは使わない)。対象は、画面や SSH に触れずに確かめられる部分(キー入力の変換、スマート句読点の戻し、base64、端末の配色の定義)。

プルリクエストと main への push では、GitHub Actions(`.github/workflows/ci.yml`)が同じ 3 つを実行する。

### 実機に入れる

開発用の署名で、ケーブルでつないだ実機に入れる。チーム ID はリポジトリに書かず、引数で渡す。

```sh
npx expo prebuild -p ios
cd ios
xcodebuild -workspace Sidegate.xcworkspace -scheme Sidegate -configuration Release \
  -destination "generic/platform=iOS" -derivedDataPath build \
  -allowProvisioningUpdates DEVELOPMENT_TEAM=<チーム ID> CODE_SIGN_STYLE=Automatic build
xcrun devicectl device install app --device <端末の UDID> \
  build/Build/Products/Release-iphoneos/Sidegate.app
```

端末の UDID は `xcrun devicectl list devices` で分かる。初めての端末は、`xcodebuild` に `-allowProvisioningDeviceRegistration` を足して登録する。

### TestFlight で配る

App Store Connect に登録済み(アプリ名 Sidegate、バンドル ID `dev.cremarch.sidegate`)。内部テストのグループ `dev` に、新しいビルドが自動で配られる。内部テストは Apple の審査なしで使える。

1. `app.json` の `ios.buildNumber` を 1 つ上げる。同じバージョンで、一度送ったビルド番号は使えない。
2. 配布用のアーカイブを作り、App Store Connect に送る。チーム ID は引数で渡す。

```sh
npx expo prebuild -p ios
cd ios
xcodebuild -workspace Sidegate.xcworkspace -scheme Sidegate -configuration Release \
  -destination "generic/platform=iOS" -archivePath build/Sidegate.xcarchive \
  -allowProvisioningUpdates DEVELOPMENT_TEAM=<チーム ID> CODE_SIGN_STYLE=Automatic archive
xcodebuild -exportArchive -archivePath build/Sidegate.xcarchive \
  -exportOptionsPlist ExportOptions.plist -exportPath build/export -allowProvisioningUpdates
```

`ExportOptions.plist` は次の内容で `ios/` に置く(`ios/` は生成物なのでリポジトリには入らない)。署名は Apple 側で管理する配布用証明書で行われる。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>signingStyle</key><string>automatic</string>
</dict>
</plist>
```

送ったあと、Apple 側の処理に数分から 30 分ほどかかる。処理が終わると、TestFlight アプリから入れられる。TestFlight のビルドは 90 日で期限が切れる。

暗号化の申告は、App Store Connect の質問に「標準的な暗号化アルゴリズム」「フランスでは配信しない」と答えた。この回答では申告の必要がない扱いになるので、`app.json` に `usesNonExemptEncryption: false` を書いている。暗号化の使い方を変えたり、フランスで配信したりするときは、申告を見直す。

### アイコン

元データは `assets/icon-src/` の SVG。明るいモード用(`light.svg`)、暗いモード用(`dark.svg`)、色合いを変えるモード用(`tinted.svg`)の 3 枚がある。直したら、1024 ピクセルで透明なしの PNG に書き出し直す。

```sh
nix shell nixpkgs#librsvg nixpkgs#imagemagick -c sh -c '
  rsvg-convert -w 1024 -h 1024 assets/icon-src/light.svg  | magick - -alpha off -strip PNG24:assets/icon.png
  rsvg-convert -w 1024 -h 1024 assets/icon-src/dark.svg   | magick - -alpha off -strip PNG24:assets/icon-dark.png
  rsvg-convert -w 1024 -h 1024 assets/icon-src/tinted.svg | magick - -alpha off -strip PNG24:assets/icon-tinted.png
'
```

### シミュレータでの確認

開発ビルドをシミュレータに入れたあと、Maestro で接続までを通しで確かめられる。Maestro はシミュレータの中だけを操作するので、Mac のマウスやキーボードは使わない。

```sh
npm start                                   # 開発用サーバー(別のターミナルで)
nix shell nixpkgs#maestro -c maestro test -e USERNAME=$(whoami) .maestro/connect.yaml
```

接続先は既定でこの Mac 自身(`127.0.0.1`)。事前に、設定画面の公開鍵を `~/.ssh/authorized_keys` に登録しておく。シミュレータからの接続だけに絞るなら、行の先頭に `from="127.0.0.1,::1"` を付ける。

シミュレータでは Mac のキーボードで入力するので、画面キーボードと補助キーバーは出ない。この 2 つは実機で確かめる。

Xcode 27 では Simulator アプリが Device Hub(`Xcode.app/Contents/Applications/DeviceHub.app`)に変わっている。
