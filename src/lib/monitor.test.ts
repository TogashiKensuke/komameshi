import { spawnSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { isValidSyncCode, SYNC_CODE_HEADER } from './sync-contract';
import { listRepoDir, readRepoSource } from './test-support';

// 毎日の本番監視（.github/workflows/monitor.yml）の判定と起票。
// ワークフローの run をそのまま bash で動かし、curl / gh / sleep だけを偽物に置き換える（通信も起票もしない）。

// 1件ごとに bash を起動するので、プロセス起動の遅い Windows では既定の5秒を超えうる。
vi.setConfig({ testTimeout: 30_000 });

const SITE = 'https://komameshi.gatowostudio.com';
const TOP_TAGLINE = 'その日の食事バランスを、5区分の「つ」で。';
const APP_HEADING = 'komameshi ― 5区分で献立バランスを記録';
const RESPONSE_SECRET = 'RESPONSE-BODY-SECRET';
const CURL_TIMEOUT_MESSAGE = 'curl: (28) Operation timed out';

/** ワークフローに1つだけある `run: |` の中身を、字下げを外して返す。 */
function extractRunScript(source: string): string {
  const blocks = source.split(/^ {8}run: \|\n/m).slice(1);
  if (blocks.length !== 1) throw new Error(`monitor.yml の run は1つの想定（実際は ${blocks.length}）`);
  return blocks[0].replace(/^ {10}/gm, '');
}

const workflow = readRepoSource('.github/workflows/monitor.yml').replace(/\r\n/g, '\n');
const monitorScript = extractRunScript(workflow);

interface Reply {
  /** `timeout` は curl が時間切れで終わったことを表す。 */
  status: string;
  body: string;
}

const healthy = {
  top: { status: '200', body: TOP_TAGLINE },
  app: { status: '200', body: APP_HEADING },
  sync: { status: '400', body: 'invalid code' },
  'sync-read': { status: '404', body: 'null' },
} satisfies Record<string, Reply>;

type CheckName = keyof typeof healthy;
const checkNames = Object.keys(healthy) as CheckName[];

interface Scenario {
  replies?: Partial<Record<CheckName, Partial<Reply>>>;
  forceFail?: string;
  /** Open の Issue が既にあり、そのコメントの取得（gh issue view）に失敗する検査。 */
  unreadableIssue?: CheckName;
}

const quote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;

/** 監視を1回動かす。偽の curl / gh は、受け取った引数を `CURL`・`CREATE` で始まる1行に記録する。 */
function runMonitor({ replies = {}, forceFail = '', unreadableIssue }: Scenario = {}) {
  const reply = (name: CheckName) => {
    const { status, body } = { ...healthy[name], ...replies[name] };
    return `status=${quote(status)}; body=${quote(`${body}\n${RESPONSE_SECRET}`)}`;
  };
  const fakes = `
FORCE_FAIL=${quote(forceFail)}
RUN_URL=https://example.test/run
exec 3>&2 # 監視は curl の stderr をファイルへ逃がすので、記録は別の口に出す
sleep() { :; }
curl() {
  echo "CURL $*" >&3
  local out="" header="" status="" body=""
  while [ "$#" -gt 1 ]; do
    case "$1" in
      -o) out="$2" ;;
      -H) header="$2" ;;
    esac
    shift
  done
  case "$1\${header:+ with-code}" in
    "${SITE}/") ${reply('top')} ;;
    "${SITE}/app") ${reply('app')} ;;
    "${SITE}/api/sync") ${reply('sync')} ;;
    "${SITE}/api/sync with-code") ${reply('sync-read')} ;;
    *) return 6 ;;
  esac
  if [ "$status" = timeout ]; then
    echo ${quote(CURL_TIMEOUT_MESSAGE)} >&2
    printf 000
    return 28
  fi
  printf '%s' "$body" > "$out"
  printf '%s' "$status"
}
gh() {
  case "$1 $2" in
    "issue create")
      # 本文の改行をつぶして1行の記録にする
      echo "CREATE $*" | tr '\\n' ' '
      echo ;;
    "issue list")
      # unreadableIssue の検査にだけ、Open の Issue（#7）があると答える
      case "$*" in *${quote(`<!-- monitor:${unreadableIssue ?? 'なし'} -->`)}*) echo 7 ;; esac ;;
    "issue view") return 1 ;; # コメントの取得は常に失敗する
  esac
}
`;
  // GitHub Actions は shell を指定しない run を bash -e で動かす。
  const result = spawnSync('bash', ['-e', '-s'], { input: fakes + monitorScript, encoding: 'utf8' });
  if (result.error) throw result.error;
  const lines = `${result.stdout}\n${result.stderr}`.split('\n');
  const created = lines.filter((line) => line.startsWith('CREATE '));
  return {
    exitCode: result.status,
    output: lines.join('\n'),
    passed: lines.flatMap((line) => line.match(/^OK: (\S+)/)?.[1] ?? []),
    requests: lines.filter((line) => line.startsWith('CURL ')),
    created,
    /** 起票した Issue の指紋（検査名）。 */
    createdIssues: created.map((line) => line.match(/<!-- monitor:(\S+) -->/)?.[1]),
  };
}

describe('本番監視（monitor.yml）', () => {
  it('すべて正常なら、全検査を1回ずつ行って起票しない', () => {
    const run = runMonitor();
    expect(run.exitCode, run.output).toBe(0);
    expect(run.passed).toEqual(checkNames);
    expect(run.requests).toHaveLength(checkNames.length);
    expect(run.createdIssues).toEqual([]);
  });

  it('監視用コードに保存データがあっても（200）正常とみなす', () => {
    expect(runMonitor({ replies: { 'sync-read': { status: '200', body: '{}' } } }).createdIssues).toEqual([]);
  });

  it.each<[string, Scenario['replies'], CheckName[]]>([
    ['/app がリダイレクトになった', { app: { status: '301' } }, ['app']],
    ['/app が別のページを返した', { app: { body: TOP_TAGLINE } }, ['app']],
    ['同期の Function が消えた', { sync: { status: '404' }, 'sync-read': { status: '404' } }, ['sync']],
    ['同期の Function が落ちた', { sync: { status: '502' }, 'sync-read': { status: '502' } }, ['sync', 'sync-read']],
    ['保存先が故障した', { 'sync-read': { status: '500' } }, ['sync-read']],
    ['保存先の応答が時間切れになった', { 'sync-read': { status: 'timeout' } }, ['sync-read']],
    ['監視用コードが形式違反になった', { 'sync-read': { status: '400' } }, ['sync-read']],
    ['応答の状態が取れない', { 'sync-read': { status: '' } }, ['sync-read']],
  ])('%s → 該当する検査だけ起票する', (_label, replies, expected) => {
    expect(runMonitor({ replies }).createdIssues).toEqual(expected);
  });

  it('時間切れのときは、curl のエラーを証拠としてIssueに書く', () => {
    const run = runMonitor({ replies: { 'sync-read': { status: 'timeout' } } });
    expect(run.created[0]).toContain(`期待ステータス 200/404 に対し 000 ${CURL_TIMEOUT_MESSAGE}`);
  });

  it('1つの検査でIssueを読めなくても、残りの検査は行い、最後にジョブを失敗させる', () => {
    const run = runMonitor({ unreadableIssue: 'top', replies: { app: { status: '301' } } });
    expect(run.passed).toEqual(['top', 'sync', 'sync-read']);
    expect(run.createdIssues).toEqual(['app']);
    expect(run.exitCode).toBe(1);
  });

  it.each(checkNames)('force_fail=%s は、その検査だけのIssueを立てる', (name) => {
    expect(runMonitor({ forceFail: name }).createdIssues).toEqual([name]);
  });

  it('force_fail の説明に、すべての検査名が載っている', () => {
    expect(workflow).toContain(`失敗扱いにする検査名を1つ（${checkNames.join(' / ')}。`);
  });

  it('読み取りだけを行い、応答の本文をログにもIssueにも出さない', () => {
    const run = runMonitor({ replies: { app: { status: '500' }, 'sync-read': { status: '500' } } });
    expect(run.createdIssues).toEqual(['app', 'sync-read']);
    expect(run.output).not.toContain(RESPONSE_SECRET);
    expect(run.requests).toHaveLength(checkNames.length + 2 * 2); // 失敗した2件は、やり直しが2回ずつ増える
    for (const request of run.requests) {
      // 使ってよい引数だけを並べる。-X や -d（書き込み）、-L（/app の 301 を見逃す）を足すと落ちる。
      expect(request).toMatch(/^CURL -sS -o \S+ -w %\{http_code\} --max-time \d+ (-H x-sync-code: \S+ )?https:\S+$/);
    }
  });

  it('監視用コードは同期の契約に合い、sync-read だけが送る', () => {
    const codes = runMonitor().requests.flatMap(
      (request) => request.match(new RegExp(`${SYNC_CODE_HEADER}: (\\S+)`))?.[1] ?? [],
    );
    expect(codes).toEqual(['WATCHCHECK']);
    expect(isValidSyncCode(codes[0])).toBe(true);
  });

  it.each([
    ['top', '/', TOP_TAGLINE, 'index.astro'],
    ['app', '/app', APP_HEADING, 'app.astro'],
  ])('%s の期待文言は、そのページにだけある（文言を変えたら監視も直す）', (name, path, marker, page) => {
    expect(workflow).toContain(`"${name}|${SITE}${path}|200|${marker}|"`);
    const pages = listRepoDir('src/pages').filter((file) => file.endsWith('.astro'));
    expect(pages.filter((file) => readRepoSource(`src/pages/${file}`).includes(marker))).toEqual([page]);
  });
});
