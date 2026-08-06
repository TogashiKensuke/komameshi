import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// テストからリポジトリのソースを読むための共通口。
//
// なぜ要るか: 「ソースを文字列として検査する」テストが5ファイルに増え、読み方が3種類に分かれていた。
// とくに `fileURLToPath(new URL(..., import.meta.url))` は **jsdom 環境のテストでは使えない**
// （`import.meta.url` が http: になり「URL must be of scheme file」で落ちる）。
// どれを写すかを次の人に判断させないよう、分岐をここに閉じる（craftsman 指摘 2026-08-06）。
//
// vitest は設定ファイルのあるリポジトリ直下を cwd にするので、そこからの相対で解決する。

/** リポジトリ直下からの相対パスでソースを読む（例: `src/lib/affiliate.ts`）。 */
export function readRepoSource(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

/** リポジトリ直下からの相対パスでディレクトリを列挙する（例: `src/pages`）。 */
export function listRepoDir(relPath: string): string[] {
  return readdirSync(resolve(process.cwd(), relPath));
}
