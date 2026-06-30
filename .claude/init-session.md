# project-init セッションログ — komameshi

## 取り込んだアセット
- システム名: komameshi
- 本番ドメイン: https://komameshi.gatowostudio.com （gatowostudio.com のサブドメイン）
- 仕様書: c:\Users\dekka\Desktop\meal-balance-spec.md （v2 縮小版・精読済み）
- GitHub: https://github.com/TogashiKensuke/komameshi （private・現状空リポジトリ）

## 仕様書から確定している事項（Layer 1〜5 相当）

### Layer 1: 何を作るか
食事バランスガイドの「つ(SV)」の5区分（主食/副菜/主菜/牛乳乳製品/果物）で
日単位の献立を記録し、過不足を色分け可視化し、指定日数ぶんの買い物リストを
合算生成するツール。栄養素計算ではなく「5区分SVの過不足」に特化。
- 形態: PWA（React, Web兼スマホ1コード）＋ 読み物サイト（Astro静的, SEO/アフィリ土台）

### Layer 2: 目的と制約
- ターゲット: 健康な一般成人（自炊する個人）
- 提供価値: その日のバランス過不足が即わかる／指定日数の買い物リストが自動でまとまる
- 収益: サブドメインで AdSense ＋ Amazonアソシエイト（調理器具）

### Layer 3: 技術選定
- 読み物: Astro 静的
- ツール: React → PWA化（manifest/SW/iOS・Android インストール誘導）
- データ: 静的JSON(料理例) + localStorage/IndexedDB(plan) + 任意同期(Netlify Functions/Blobs)
- ホスティング: Netlify（サブドメイン）
- 保存/同期: ローカル先行 + 任意の「同期コード」方式（PIIなし・last-write-wins）

### Layer 4: ドメイン知識（glossary 候補あり）
- SV(つ)、5区分、目標SV3択(low/basic/high)、過不足判定(under/ok/over) など → glossary.md 生成対象

### Layer 5: 完成基準（実装フェーズ P0〜P5 が仕様§12に定義済み）
- P0 シードデータ → P1 入力UI/過不足バー → P2 買い物リスト → P3 PWA化 →
  P4 ローカル保存/同期コード → P5 読み物・アフィリ → v2(アカウント等)

### 法的・コンプラ（仕様§11）
- 公式コマのイラスト不使用・独自UIで可視化／政府公認誤認NG／効能断定NG／
  ディスクレーマ必須（非公式ツール）／Amazonアソシエイト表記・プラポリ・Cookie同意

## Opus の推測ログ
- プロジェクトタイプ: 「ソフトウェア開発 ＋ コンテンツ制作」のハイブリッドと推測。
  根拠: React PWA ツールと Astro 読み物サイトの両方を持ち、後者が SEO/アフィリ収益の土台。
- spec.md 生成対象と判断: 機能項目3個以上＋公開/収益化前提のため（汎用ゲート該当）。
- glossary.md 生成対象と判断: Layer4 のドメイン用語が複数（SV/区分/目標SV等）。

## 未確認・ユーザー判断待ち（Phase 2 で質問）
1. プロジェクトタイプの確定
2. リポジトリ/アプリ構成（Astro と React の同居方式）
3. 開発体制（個人/公開収益化前提/チーム）
4. Netlify アカウント種別（無料枠の従来枠 or 新クレジット制）
