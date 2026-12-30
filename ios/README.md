# Glint for iOS

iPhone(iOS 27 以降)向けの Glint です。SwiftUI で書いてあり、iPhone Duo を開くと見開きで読めます。

## 準備

```bash
mise run ios:prepare   # リーダーのページ、翻訳、アイコンを生成する
open ios/Glint.xcodeproj
```

生成物(`ios/web` と `ios/Glint/Icons.xcassets`)は commit しません。フロントエンドを変更したら、もう一度実行してください。アイコンの生成には Playwright の WebKit が必要です(`cd frontend && pnpm exec playwright install webkit`)。

## iPhone に入れる

無料の Apple ID で入れられます。

1. Xcode の Settings > Accounts に Apple ID を追加する。
2. iPhone を Mac につなぎ、iPhone のデベロッパモードを有効にする。
3. Glint ターゲットの Signing & Capabilities で、自分の Team を選ぶ。
4. 実行先に iPhone を選んで Run する。
5. 初回だけ、iPhone の 設定 > 一般 > VPN とデバイス管理 で開発元を信頼する。

無料の Apple ID では 7 日で起動できなくなります。もう一度 Run すれば使えます。アプリを削除しなければ、本やハイライトは残ります。

## テスト

```bash
mise run ios:test                                   # すべて
scripts/test-ios.sh -only-testing:GlintTests        # 単体テストだけ
GLINT_IOS_DEVICE="iPhone 17" scripts/test-ios.sh    # 別のシミュレータで
```

## Mac 版との違い

- 本棚は Mac と同期しません。
- 読み上げは iOS の声だけを使います。
- MCP サーバー、ショートカットの変更、自動アップデートはありません。
