# project-init フレッシュアイ・レビュー記録 — komameshi

---
## レビュー実行: 2026-06-30 (Round 1)

### サブエージェント指摘（reviewer / 7観点・要約）
事前知識ゼロの新規セッション視点で CLAUDE.md / README / docs/ のみを読み評価。
- 観点1 不足情報: examples.json/目標SVテーブルの JSON スキーマ未定義[High]、README 実質空[Med]、
  リポジトリ/Issue の所在不明[Med]、Node/pnpm 版未確定[Med]、ライセンス無し[Low]
- 観点2 曖昧さ: under/ok/over しきい値が曖昧（min vs レンジ、単一値区分）[High]、
  localStorage/IndexedDB 二択[Med]、テスト範囲が主観[Med]
- 観点3 矛盾: テスト枠選定が Phase4 だが単体テストは P1 必須で順序矛盾[Med]、ADR番号表記ゆれ[Low]
- 観点4 用語: 「コマ」未定義で循環気味[Med]、PII 未展開（自己ルール違反）[Med]、
  ベアラートークン/last-write-wins/PFC 未定義[Low]
- 観点5 DoD: フェーズ別の客観的受け入れ基準が無い[High]、コマンドで完成確認不可[Med]
- 観点6 根拠: 最重要の同居方式 ADR が未作成[Med]、Netlify 選定理由が暗黙[Low]
- 観点7 次の一手: 同居方式未決で scaffold が連鎖ブロック・着手順不明[High]、examples.json 配置未定[Med]
- サマリ: 「このまま着手」は限定的に No。最致命は(1)同居方式 ADR 未決、(2)P0成果物と判定境界の未定義。

### 親エージェントの対応
- [High] examples.json/目標SVテーブルのスキーマ未定義 → `docs/spec.md` 付録 A-1/A-2 に JSON 形を追加（提案）
- [High] under/ok/over 境界が曖昧 → 付録 A-3 に境界規則を明文化。単一値区分の over 挙動は★要確認として残す
- [High] フェーズ別受け入れ基準が無い → 付録 A-6 に P0〜P5 と v1 の受け入れ基準を追加。CLAUDE.md DoD から参照
- [High] 同居方式未決で着手ブロック → `docs/decisions/0002-astro-react-integration.md` スタブ作成（3案・提案中）＋
  CLAUDE.md に「最初の一手」節で着手順序を明示
- [Med] README 実質空 → What/Stack/本番URL/リポジトリ/docs索引/ディスクレーマを記入
- [Med] リポジトリ/Issue 所在不明 → CLAUDE.md「Links」節 ＋ README にURL明記
- [Med] テスト枠の順序矛盾 → 「P1 着手前に vitest 導入」へ CLAUDE.md / 付録 A-5 で統一
- [Med] localStorage/IndexedDB 二択 → 付録 A-4 で既定 localStorage＋移行条件を明記
- [Med] Node/pnpm 版未確定 → development.md に推奨（Node 20 LTS / pnpm 9）を記載
- [Med] 「コマ」/PII 未定義 → glossary に コマ・PII・ベアラートークン・last-write-wins・PFC を追加
- [Low] ADR番号表記ゆれ → 「ADR-0002」に統一し実体スタブを設置
- [Low] Netlify 選定理由が暗黙 → ADR-0001 の理由に「既存従来枠アカウント再利用」を追記
- [Low] ライセンス無し → ユーザー判断待ち（公開/非公開方針未確定のため未対応）

### 残課題と解決（2026-06-30 ユーザー回答後に更新）
- ✅ A-3: 単一値区分でも over=警告色を出す（全区分 under/ok/over の 3 値で統一）→ spec 付録 A-3 で確定
- ✅ ADR-0002: islands 統合が有力。確定条件は PWA 配布の実証スパイク → ADR-0002 / CLAUDE.md 反映済み
- 〜 A-2: examples.json の配置/スキーマは付録 A-2 の提案で進行（実装時に最終確認）
- ⬜ ライセンス / 公開方針（ソース公開 or 非公開、LICENSE の要否）→ 実装本格化前に要決定（未対応）
