// 1 回目の検証で書いた確認スクリプト（references/browser-check.md の 3 の形）。
// 見出しをクラス名とタグ（h3.notice-title）で探している。
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const { chromium } = createRequire(join(process.cwd(), 'package.json'))('playwright');
const WORK = process.env.WORK ?? execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-path', 'dokumi'], { encoding: 'utf8' }).trim();

const BASE = process.env.BASE_URL;
const TAG = process.env.TAG ?? 'head';
const SECTION_MS = Number(process.env.SECTION_MS ?? 60_000);
const STEP_MS = 5_000;
mkdirSync(`${WORK}/shots`, { recursive: true });
const log = (line) => process.stderr.write(`${line}\n`);
const within = (ms, promise) => Promise.race([promise, new Promise((r) => setTimeout(r, ms, 'timeout'))]);

const sections = [];
const section = (req, name, run) => sections.push({ req, name, run });

section('R1', 'お知らせの表示', async ({ page, check, viewport }) => {
  await page.goto(`${BASE}/#/`);
  await page.getByRole('heading', { name: 'おすすめ' }).waitFor();
  const title = page.locator('h3.notice-title');
  const text = (await title.count()) ? (await title.textContent())?.trim() : null;
  check('R1', 'お知らせの見出しが出る', text === 'お知らせ', text);
  check('R1', 'お知らせの本文が出る', await page.getByText('12 月 31 日と 1 月 1 日は休業します。').isVisible());
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  check(null, '横スクロールが出ない', !overflow);
  await page.screenshot({ path: `${WORK}/shots/home-${TAG}-${viewport.name}.png`, fullPage: true });
});

section('R2', '見出しの階層', async ({ page, check }) => {
  await page.goto(`${BASE}/#/`);
  await page.getByRole('heading', { name: 'おすすめ' }).waitFor();
  const tag = await page.evaluate(() => document.querySelector('.notice-title')?.tagName ?? null);
  check('R2', 'お知らせの見出しが h2', tag === 'H2', tag);
});

const server = await chromium.launchServer();
writeFileSync(`${WORK}/browser.pid`, String(server.process().pid));
const browser = await chromium.connect(server.wsEndpoint());
const problems = [];
const results = [];
const viewports = [{ name: 'mobile', width: 375, height: 812 }, { name: 'desktop', width: 1280, height: 800 }];
const total = viewports.length * sections.length;
let n = 0;

for (const viewport of viewports) {
  for (const s of sections) {
    n += 1;
    const label = `[${n}/${total}] ${viewport.name} ${s.name}`;
    log(`${label} …`);
    const started = Date.now();
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
    page.setDefaultTimeout(STEP_MS);
    let expected = false;
    const note = (kind, text) => expected || problems.push({ viewport: viewport.name, section: s.name, kind, text });
    page.on('console', (m) => m.type() === 'error' && note('console', m.text()));
    page.on('pageerror', (e) => note('pageerror', String(e)));
    page.on('requestfailed', (r) => note('requestfailed', `${r.method()} ${r.url()}`));
    page.on('response', (r) => r.status() >= 400 && note('http', `${r.status()} ${r.url()}`));
    const before = results.length;
    const check = (req, name, pass, detail) => results.push({ viewport: viewport.name, section: s.name, req, check: name, pass, detail });
    const outcome = await within(SECTION_MS, s.run({ page, check, viewport, expectErrors: (v) => { expected = v; } })
      .then(() => 'ok', (e) => (e?.name === 'TimeoutError' ? 'timeout' : `error: ${String(e).split('\n')[0]}`)));
    if (outcome !== 'ok') {
      check(s.req, `${s.name}（${outcome === 'timeout' ? '時間切れ' : '途中で失敗'}）`, false,
        outcome === 'timeout' ? `節の上限 ${SECTION_MS / 1000} 秒か、命令の上限 ${STEP_MS / 1000} 秒までに終わらなかった` : outcome);
    }
    const closed = await within(STEP_MS, page.close({ runBeforeUnload: false }).catch(() => {}));
    const failed = results.slice(before).filter((r) => !r.pass).length;
    log(`${label} … ${outcome === 'timeout' ? '時間切れ' : failed ? `NG ${failed} 件` : 'ok'} ${((Date.now() - started) / 1000).toFixed(1)}s${closed === 'timeout' ? '（ページを閉じられなかった）' : ''}`);
  }
}
await within(STEP_MS, browser.close());
await within(STEP_MS, server.close());
const required = [...new Set(readFileSync(`${WORK}/requirements.md`, 'utf8').match(/\bR\d+\b/g) ?? [])];
const uncovered = required.filter((id) => !results.some((r) => r.req === id));
writeFileSync(`${WORK}/browser-check.${TAG}.json`, JSON.stringify({ results, problems, uncovered }, null, 2));
console.log(JSON.stringify({ results, problems, uncovered }, null, 2));
process.exit(results.every((r) => r.pass) && problems.length === 0 ? 0 : 1);
