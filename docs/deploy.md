# デプロイ・ホスティング手順（#7）

本番 `https://komameshi.gatowostudio.com` を Netlify（**従来無料枠**アカウント＝2025-09-04 以前作成）で公開する。
コード側の設定（`netlify.toml` / Functions / SW / 法的表記）は用意済み。以下の★はダッシュボード操作・
ドメイン所有権が必要で、**開発者（人間）の作業**。実デプロイ後に「公開前チェック」を必ず消化してから一般公開する。

## 1. Netlify サイト作成（★）
- Netlify で新規サイト → リポジトリ `TogashiKensuke/komameshi` を連携。
- ビルド設定は `netlify.toml` が持つ（`command = pnpm build` / `publish = dist` / `NODE_VERSION = 20` /
  `functions = netlify/functions`）。ダッシュボード側は空でよい。
- 出力は静的（Astro `output: static`）＋ Netlify Functions（同期コード）。SSR アダプタは不要。
- Netlify Blobs は Netlify 実行環境が自動構成（秘密鍵不要）。`.env` はコミットしない。

## 2. デプロイ（★）
- main へ push → 自動ビルド → 公開。PR には Deploy Preview が付く（自動デプロイ可否は運用方針で判断）。
- 初回はまず Netlify の仮 URL（`*.netlify.app`）で「公開前チェック」を通す。

## 3. サブドメイン / DNS / HTTPS（★）
- `gatowostudio.com` の DNS に `komameshi` の CNAME（Netlify のサイトを指す）を追加。
- Netlify のドメイン設定で `komameshi.gatowostudio.com` を割当。HTTPS（Let's Encrypt）を有効化。
- 公開後 `https://komameshi.gatowostudio.com/app` が **200 で開く**こと（後述の PWA 前提）。

## 4. 使用量アラート・巻き添え対策（★・重要）
- 帯域 / ビルド時間 / **関数呼び出し回数** の使用量アラートを設定（spec §9 / CLAUDE.md）。
- **1プロジェクトの枠超過は同一アカウントの全サイトを一時停止**する。同期(#6)は無認証の書き込み口の
  ため、バズ・悪用時のリスクが高い。必要なら本サイトを**別 Netlify アカウントへ分離**して巻き添えを断つ。

---

## 公開前チェック（一般公開の前に必ず消化）

### PWA（#5 の残・実機）
- [ ] iOS Safari で「共有 → ホーム画面に追加」→ standalone 起動・オフラインで `/app` が開く。
- [ ] Android Chrome で `beforeinstallprompt` 由来のバナー表示・追加・オフライン動作。
- [ ] `/app` が本番で **200**（`/app/` へ 301 しない）。301 する場合は navigateFallback の precache が
      redirect を掴むため、`netlify.toml` にリライトを追加して 200 配信にする。
      （ローカル preview では `/app`・`/app/` とも 200・301なしを確認：2026-07-03。本番 Netlify で要再確認。）

### 読み物・SEO（#1・2026-07-03 追加）
- [x] 読み物3ページ（`/guide`・`/examples`・`/kitchen-tools`）＋トップ＋`/privacy` がビルド・配信される（ローカル preview で全 200）。
- [x] `public/robots.txt` と `sitemap-index.xml` が配信。sitemap は読み物＋トップ＋`/privacy` を列挙し、空シェルの `/app` を除外。
- [ ] 本番デプロイ後、canonical（`https://komameshi.gatowostudio.com/<path>/`）・OGP・JSON-LD が実 URL で正しいか確認し、Google Search Console に sitemap を登録。
- [ ] AdSense / Amazon アフィリの実設置は #12（CMP・近傍主文）完了後（下記「法的」参照）。

### 同期コード（#6 の残・実往復）
- [ ] `pnpm dlx netlify-cli dev`（または本番）で「発行 → 別ブラウザで取得 → 編集 → LWW（後勝ち）」を実走
      （手順は `docs/development.md`）。DELETE で削除できることも確認。
- [ ] 上記「使用量アラート＋必要ならアカウント分離」を**同期公開のハードゲート**として先に済ませる。

### 法的（#8 の残・公開前ゲート。方式は ADR-0003・追跡は #12）
- [x] `src/pages/privacy.astro` の**実運営者名・連絡先**を実値化（gatowostudio / 問い合わせ窓口。commit 4937794）。
- [x] **特商法**の要否を判定（直接販売が無いため原則不要。判定は #12 に記録）。
- [ ] AdSense を設置する P5 で **Google 認定 CMP** を導入 → **Google 純正「プライバシーとメッセージ」**を採用（ADR-0003）。
      読み物＋ツール画面（/app）の両方に適用。AdSense 有効化と同時に有効化する（未対応は EEA 配信停止）。
- [ ] Amazon アフィリンクを載せる P5 ページで、規約の指定文言をリンク近傍に主文で置く＋ステマ規制の PR 明示（文言は ADR-0003・#1/P5）。
- [x] 出典の外部リンク（`src/lib/links.ts` の `MAFF_BALANCE_GUIDE_URL`）の生存確認（2026-07-03 WebFetch で 200・公式ページ在存を確認）。MAFF は URL 再編歴があり、切れると出典の信頼性が落ちる。

## 収益化の前提（P5・#1 で実施）
- AdSense: 親ドメイン `gatowostudio.com` の承認を継承（個別審査不要・同一パブリッシャーコード）。
  読み物ページを充実させ低価値判定を避ける。ツール画面にも控えめに広告を置く（核心動線を邪魔しない範囲で・殿判断 2026-07-02）。

## 参照
- `netlify.toml` / `netlify/functions/sync.mts` / `docs/development.md` / `docs/spec.md` §7・§8・§9・§10
