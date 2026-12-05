// ajimi の確認スクリプトの土台（Playwright のドライバー）。確認スクリプト（作業場所の browser-check.mjs）から呼ぶ。
// browser.mjs start で起動したブラウザにつなぎ、items.json の範囲内の項目を、条件（画面の幅など）ごとに 1 つずつ流して、
// runs/<runId>/result.json と証跡を書く。範囲外の項目は実施せず out-of-scope にする。範囲が R だけの回は、
// GET / HEAD / OPTIONS 以外の通信を止め（items.json の guard.allow に合うものを除く）、blockedRequests に残す。
//
//   import { run } from '<ajimi>/scripts/runner.mjs';
//   await run({
//     baseUrl: process.env.BASE_URL,
//     conditions: [{ name: 'mobile', width: 375, height: 812 }, { name: 'desktop', width: 1280, height: 800 }],
//     isLoggedOut: async (page) => new URL(page.url()).pathname.startsWith('/login'), // ログインが要る対象だけ
//     handlers: {
//       'T-001': async ({ page, act, step, shot }) => {
//         await act(1, '一覧を開く', '/', () => page.goto(BASE));
//         ...
//       },
//     },
//   });
//
// 環境変数: WORK（作業場所。必須）、SCOPE（その回の範囲。例: R、R,C、R,C,U,D。外への影響を入れるなら末尾に +external。必須）、
//           RUN_ID（省略時は日時）、SECTION_MS（項目ごとの上限。既定 60000）、STEP_MS（ブラウザへの 1 回の命令の上限。既定 5000）、
//           SHOTS_DIR（スクリーンショットの置き場所。既定は runs/<runId>/shots。dokumi から呼ぶときは $WORK/shots。
//           runs/<runId>/ の外に置くときは、回をまたいで名前がぶつからないよう、ファイル名の先頭に runId を付ける）。
// 進み具合は 1 項目 1 行で標準エラー出力に書く。標準出力には結果の要約（JSON）を書く。
// 終了コード: 0 = 範囲内の項目がすべて合格、1 = 合格でない項目がある、2 = 実行の失敗（items.json や result.json がスキーマに合わない、など）、
//            3 = セッションが切れた（ログインし直してもらう）、4 = ブラウザが応答しなくなった（browser.pid で止める）。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright, readSession, responding } from './browser.mjs';
import { checkItems, checkResult, hashFile, inScope, validateSchema } from './validate.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const schema = (name) => JSON.parse(readFileSync(join(here, '..', 'schemas', `${name}.schema.json`), 'utf8'));
const log = (line) => process.stderr.write(`${line}\n`);
const within = (ms, promise) => Promise.race([promise, new Promise((r) => setTimeout(r, ms, 'timeout'))]);
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
const CRUD_OF = { POST: 'C', PUT: 'U', PATCH: 'U', DELETE: 'D' };
const RANK = { R: 0, C: 1, U: 2, D: 3 };
const fail = (message) => { process.stdout.write(`${JSON.stringify({ ok: false, error: message })}\n`); process.exit(2); };
class NotReached extends Error {}

// guard.allow の pattern（URL の glob。** は / をまたぐ、* はまたがない）を正規表現にする
const globToRegExp = (glob) => new RegExp(`^${glob.split('**').map((part) => part.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')}$`);

export function parseScope(text) {
  if (!text) return null;
  const [crudPart, ...flags] = text.split('+');
  const crud = [...new Set(crudPart.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean))];
  if (!crud.length || crud.some((c) => !(c in RANK))) return null;
  return { crud, external: flags.includes('external') };
}

export async function run(opts) {
  const work = resolve(opts.work ?? process.env.WORK ?? fail('WORK（作業場所）を渡す'));
  const scope = opts.scope ?? parseScope(process.env.SCOPE);
  if (!scope) fail('SCOPE（その回の範囲。例: R、R,C、R,C,U,D+external）を渡す。範囲は利用者に選んでもらう');
  const SECTION_MS = Number(opts.sectionMs ?? process.env.SECTION_MS ?? 60_000);
  const STEP_MS = Number(opts.stepMs ?? process.env.STEP_MS ?? 5_000);
  const conditions = opts.conditions ?? [{ name: 'desktop', width: 1280, height: 800 }];
  const handlers = opts.handlers ?? {};

  const itemsPath = join(work, 'items.json');
  if (!existsSync(itemsPath)) fail(`items.json がない: ${itemsPath}`);
  const items = JSON.parse(readFileSync(itemsPath, 'utf8'));
  const itemErrors = [...validateSchema(schema('items'), items), ...checkItems(items)];
  if (itemErrors.length) fail(`items.json がスキーマに合わない: ${itemErrors.join(' / ')}`);

  const now = new Date();
  const runId = opts.runId ?? process.env.RUN_ID ?? now.toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
  const runDir = join(work, 'runs', runId);
  if (existsSync(runDir)) fail(`同じ runId の結果がもうある: ${runDir}（前の回を上書きしない）`);
  const shotsDir = resolve(opts.shotsDir ?? process.env.SHOTS_DIR ?? join(runDir, 'shots'));
  const sharedShots = relative(runDir, shotsDir).startsWith('..');
  mkdirSync(runDir, { recursive: true });
  mkdirSync(shotsDir, { recursive: true });

  const session = readSession(work);
  if (!session) fail('ブラウザが起動していない（browser.mjs start で起動する）');
  if (!(await responding(session.cdpUrl)).ok) fail('ブラウザが応答しない（browser.mjs status で確かめる）');
  const pw = loadPlaywright(work);
  if (!pw) fail('Playwright がない');
  const browser = await pw.chromium.connectOverCDP(session.cdpUrl, { timeout: 15_000 });
  const context = browser.contexts()[0] ?? fail('ブラウザの既定のコンテキストがない');

  const rOnly = scope.crud.length === 1 && scope.crud[0] === 'R';
  const guard = rOnly ? 'enforced' : 'none';
  const allow = items.guard.allow.map((a) => ({ re: globToRegExp(a.pattern), methods: a.methods }));
  const allowed = (method, url) => allow.some((a) => a.re.test(url) && (!a.methods || a.methods.includes(method)));

  const axePath = opts.axePath ?? process.env.AXE_PATH ?? join(work, 'tools', 'package', 'axe.min.js');
  const axeInfo = { ran: false, files: [] };
  let scanAxe = null;
  const results = [];
  const findings = [];
  const actions = [];
  const strip = (u) => { try { const x = new URL(u); return `${x.origin}${x.pathname}`; } catch { return String(u); } };
  const text = (v) => (v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v));

  // 範囲外と、処理のない項目を先に決める（条件によらない）
  const runnable = [];
  for (const item of items.items) {
    if (!inScope(item, scope)) {
      const why = item.steps.filter((s) => !scope.crud.includes(s.crud) || (s.external && !scope.external))
        .map((s) => `手順 ${s.n} が ${s.crud}${s.external ? '（外への影響あり）' : ''}`).join('、');
      results.push({ itemId: item.id, status: 'out-of-scope', detail: `範囲（${scope.crud.join(',')}${scope.external ? '+external' : ''}）の外: ${why}。実施していない`,
        steps: item.steps.map((s) => ({ n: s.n, status: 'not-run', expected: s.expected, observed: '' })),
        evidence: [], blockedRequests: [], consoleErrors: [], failedRequests: [] });
    } else if (!handlers[item.id]) {
      results.push({ itemId: item.id, status: 'not-reached', detail: '確認スクリプトにこの項目の処理がない',
        steps: item.steps.map((s) => ({ n: s.n, status: 'not-run', expected: s.expected, observed: '' })),
        evidence: [], blockedRequests: [], consoleErrors: [], failedRequests: [] });
    } else runnable.push(item);
  }

  const total = runnable.length * conditions.length;
  let n = 0;
  let stopReason = null; // セッション切れやブラウザの無応答で、残りを流さないとき
  let exitCode = 0;
  for (const condition of conditions) {
    for (const item of runnable) {
      n += 1;
      const label = `[${n}/${total}] ${condition.name} ${item.id} ${item.title}`;
      const base = { itemId: item.id, condition: condition.name, evidence: [], blockedRequests: [], consoleErrors: [], failedRequests: [] };
      if (stopReason) {
        results.push({ ...base, status: 'not-reached', detail: stopReason, steps: item.steps.map((s) => ({ n: s.n, status: 'not-run', expected: s.expected, observed: '' })) });
        log(`${label} … 流していない（${stopReason}）`);
        continue;
      }
      log(`${label} …`);
      const started = Date.now();
      const r = { ...base };
      const stepResults = new Map();
      let current = null;
      let expected = false;
      let collector = null;
      const page = await context.newPage();
      await page.setViewportSize({ width: condition.width ?? 1280, height: condition.height ?? 800 });
      if (condition.theme) await page.emulateMedia({ colorScheme: condition.theme });
      page.setDefaultTimeout(STEP_MS);
      page.setDefaultNavigationTimeout(Math.max(STEP_MS, 15_000));
      page.on('console', (m) => { if (m.type() === 'error' && !expected) r.consoleErrors.push(m.text()); });
      page.on('pageerror', (e) => { if (!expected) r.consoleErrors.push(`pageerror: ${String(e)}`); });
      page.on('request', (q) => { if (collector) collector.push({ q, entry: { method: q.method(), url: strip(q.url()), status: null } }); });
      page.on('response', (res) => {
        if (collector) for (const c of collector) if (c.q === res.request()) c.entry.status = res.status();
        if (res.status() >= 400 && !expected) r.failedRequests.push(`${res.status()} ${res.request().method()} ${strip(res.url())}`);
      });
      page.on('requestfailed', (q) => {
        const err = q.failure()?.errorText ?? '';
        if (/ERR_BLOCKED_BY_CLIENT/.test(err)) return; // 歯止めで止めたもの。blockedRequests に残している
        if (!expected) r.failedRequests.push(`${q.method()} ${strip(q.url())} ${err}`);
      });
      if (guard === 'enforced') {
        try { // service worker を通さず、すべての通信を page.route に通す
          const cdp = await context.newCDPSession(page);
          await cdp.send('Network.enable');
          await cdp.send('Network.setBypassServiceWorker', { bypass: true });
        } catch { /* 使えなければそのまま */ }
        await page.route('**/*', (route) => {
          const q = route.request();
          if (SAFE.has(q.method()) || allowed(q.method(), q.url())) return route.continue();
          r.blockedRequests.push({ method: q.method(), url: strip(q.url()), itemId: item.id, step: current });
          if (collector) for (const c of collector) if (c.q === q) c.entry.blocked = true;
          return route.abort('blockedbyclient');
        });
      }
      const save = (type, name, data, note) => {
        const file = join(runDir, type, `${item.id}-${condition.name}-${name}.${typeof data === 'string' ? 'txt' : 'json'}`);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
        const e = { type, path: relative(runDir, file), ...(note ? { note } : {}) };
        r.evidence.push(e);
        return e.path;
      };
      const api = {
        page, item, condition, baseUrl: opts.baseUrl, runDir,
        // 手順 n の操作。操作の間に出た通信を記録し、通信から CRUD を付ける
        act: async (stepN, action, target, fn) => {
          current = stepN;
          const mine = [];
          collector = mine;
          try { return await fn(); } finally {
            await page.waitForTimeout(200).catch(() => {}); // 操作の直後に出る通信を拾う
            collector = null;
            const requests = mine.map((c) => c.entry);
            const crud = requests.reduce((a, q) => { const c = CRUD_OF[q.method] ?? 'R'; return RANK[c] > RANK[a] ? c : a; }, 'R');
            actions.push({ seq: actions.length + 1, itemId: item.id, condition: condition.name, action, target, crud, requests });
          }
        },
        // 手順 n の判定。observed は実際に見えた値
        step: (stepN, pass, observed) => { current = stepN; stepResults.set(stepN, { pass: Boolean(pass), observed: text(observed) }); },
        shot: async (name, options = {}) => {
          const file = join(shotsDir, `${sharedShots ? `${runId}-` : ''}${item.id}-${condition.name}-${name}.png`);
          await page.screenshot({ path: file, fullPage: true, ...options });
          r.evidence.push({ type: 'screenshot', path: relative(runDir, file) });
          return file;
        },
        save, // save('measurement', '名前', 値, '注記')。dom / measurement / console / network
        finding: ({ kind = 'other', summary, evidence = [] }) => {
          findings.push({ id: `F-${String(findings.length + 1).padStart(3, '0')}`, kind, summary, url: strip(page.url()), evidence, relatedItemId: item.id });
        },
        axe: async (state) => {
          if (!existsSync(axePath)) { axeInfo.reason = `axe がない: ${axePath}`; return null; }
          if (!scanAxe) { process.env.AXE_PATH = axePath; ({ scan: scanAxe } = await import('./axe-scan.mjs')); }
          const res = await scanAxe(page, state);
          const p = save('axe', state, res);
          axeInfo.ran = true;
          axeInfo.files.push(p);
          return res;
        },
        expectErrors: (v) => { expected = Boolean(v); },
        notReached: (reason) => { throw new NotReached(reason); },
      };

      const outcome = await within(SECTION_MS, Promise.resolve().then(() => handlers[item.id](api))
        .then(() => 'ok', (e) => e));
      // 操作が例外で止まったら、その手順を不合格にし、例外の文を observed に残す
      if (outcome !== 'ok' && outcome !== 'timeout' && !(outcome instanceof NotReached) && current && !stepResults.has(current)) {
        stepResults.set(current, { pass: false, observed: String(outcome?.message ?? outcome).split('\n')[0] });
      }
      r.steps = item.steps.map((s) => {
        const got = stepResults.get(s.n);
        return { n: s.n, status: got ? (got.pass ? 'pass' : 'fail') : 'not-run', expected: s.expected, observed: got?.observed ?? '' };
      });
      const firstBad = r.steps.find((s) => s.status !== 'pass');
      const blockedAt = firstBad && r.blockedRequests.some((b) => b.step === firstBad.n);
      if (outcome instanceof NotReached) { r.status = 'not-reached'; r.detail = outcome.message; }
      else if (outcome === 'timeout') { r.status = 'timeout'; r.detail = `項目の上限 ${SECTION_MS / 1000} 秒までに終わらなかった（手順 ${current ?? '-'} の途中）`; }
      else if (blockedAt) { r.status = 'blocked'; r.detail = `歯止めが手順 ${firstBad.n} の送信（${r.blockedRequests.filter((b) => b.step === firstBad.n).map((b) => `${b.method} ${b.url}`).join('、')}）を止めたため、最後まで進めなかった${outcome !== 'ok' ? `: ${String(outcome).split('\n')[0]}` : ''}`; }
      else if (outcome !== 'ok') { r.status = 'fail'; r.detail = `途中で失敗: ${String(outcome?.name === 'TimeoutError' ? `命令の上限 ${STEP_MS / 1000} 秒までに終わらなかった: ${outcome.message}` : outcome).split('\n')[0]}`; }
      else if (!firstBad) r.status = 'pass';
      else { r.status = 'fail'; if (firstBad.status === 'not-run') r.detail = `手順 ${firstBad.n} の結果が記録されていない`; }

      if (opts.isLoggedOut && r.status !== 'not-reached') {
        const out = await within(STEP_MS, opts.isLoggedOut(page).catch(() => false));
        if (out === true) {
          r.status = 'not-reached';
          r.detail = 'セッションが切れた（ログイン画面に戻された）';
          stopReason = 'セッションが切れたため流していない。利用者にログインし直してもらい、残りを流す';
          exitCode = 3;
        }
      }
      r.durationMs = Date.now() - started;
      results.push(r);
      const closed = await within(STEP_MS, page.close({ runBeforeUnload: false }).catch(() => {}));
      if (closed === 'timeout' || outcome === 'timeout') {
        // 止まったタブを閉じた後、ブラウザが応答するかを確かめる。応答すれば、ログインを保ったまま次に進む
        if (!(await responding(session.cdpUrl)).ok) {
          stopReason = 'ブラウザが応答しないため流していない。browser.pid でプロセスグループごと止め、起動し直してから残りを流す';
          exitCode = 4;
        }
      }
      const failed = r.steps.filter((s) => s.status === 'fail').length;
      log(`${label} … ${r.status === 'pass' ? 'ok' : r.status === 'fail' ? `NG ${failed} 件` : r.status === 'timeout' ? '時間切れ' : r.status} ${(r.durationMs / 1000).toFixed(1)}s${closed === 'timeout' ? '（タブを閉じられなかった）' : ''}`);
    }
  }
  await within(STEP_MS, browser.close()); // つないだだけなので、ブラウザは閉じない（接続を切る）

  const doc = {
    schema_version: '1.0',
    runId,
    startedAt: now.toISOString(),
    finishedAt: new Date().toISOString(),
    itemsHash: hashFile(itemsPath),
    driver: { name: 'playwright', version: pw.version },
    guard,
    scope,
    target: {
      url: opts.baseUrl ?? '',
      conditions,
      browser: { name: 'chromium', version: browser.version?.() ?? session.browser ?? 'unknown', headless: session.headless },
    },
    scripts: [resolve(process.argv[1])],
    results,
    findings,
    actions,
    axe: axeInfo.ran ? { ran: true, files: axeInfo.files } : { ran: false, files: [], reason: axeInfo.reason ?? 'この回では実行していない' },
  };
  const resultPath = join(runDir, 'result.json');
  writeFileSync(resultPath, JSON.stringify(doc, null, 2));
  const errors = [...validateSchema(schema('result'), doc)];
  if (!errors.length) errors.push(...checkResult(doc, { items, itemsPath, resultDir: runDir }));
  const counts = {};
  for (const x of results) counts[x.status] = (counts[x.status] ?? 0) + 1;
  const notPass = results.some((x) => x.status !== 'pass' && x.status !== 'out-of-scope');
  if (!exitCode) exitCode = errors.length ? 2 : notPass ? 1 : 0;
  process.stdout.write(`${JSON.stringify({ ok: exitCode === 0, runId, result: resultPath, guard, scope, counts,
    blockedRequests: results.flatMap((x) => x.blockedRequests), stopped: stopReason, schemaErrors: errors }, null, 2)}\n`);
  process.exit(exitCode);
}
