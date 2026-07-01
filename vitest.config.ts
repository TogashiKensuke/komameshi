import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 既定は node 環境（純ロジックのテスト）。React コンポーネントの smoke テストは
  // 各ファイル冒頭の `// @vitest-environment jsdom` で jsdom に切り替える。
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'netlify/**/*.test.{ts,mts}'],
    environment: 'node',
  },
  // React 19 の自動 JSX ランタイムで .tsx を変換する（esbuild）。
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: 'react',
  },
});
