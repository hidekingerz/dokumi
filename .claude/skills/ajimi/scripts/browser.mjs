#!/usr/bin/env node
// ajimi のブラウザを、使い捨てのプロファイルで起動し、開いたままにする。確認スクリプト（runner.mjs）は、起動中のブラウザにつないで操作する。
// ログインは、このブラウザで利用者がする。ajimi はログイン画面に何も入力しない。
// 使い方:
//   node browser.mjs start  --work <作業場所> [--headed] [--url <開く URL>]
//   node browser.mjs status --work <作業場所>     プロセスがあるか、応答するか
//   node browser.mjs pages  --work <作業場所>     開いているタブの URL（クエリと # の後ろを除く）と題名。ログインの後の画面に届いたかを確かめる
//   node browser.mjs stop   --work <作業場所>     プロセスグループごと止め、使い捨てのプロファイルを消す
// 書くファイル: <作業場所>/browser.pid（ブラウザの PID。プロセスグループの先頭）、<作業場所>/browser.json（接続先とプロファイルの場所）、
//               <作業場所>/browser.log（ブラウザの出力）。プロファイルは mktemp と同じ形で一時ディレクトリに作り、stop で消す。
// プロセスのコマンドラインや環境変数は表示しない。出力は JSON。
// 終了コード: 0 = 成功、1 = 求めた状態にならなかった（応答しない、プロファイルを消せない）、2 = 実行の失敗、3 = 画面のある環境でないので headed で開けない。
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (value, code = 0) => { process.stdout.write(`${JSON.stringify(value, null, 2)}\n`); process.exit(code); };

// Playwright を、プロジェクトの直下、環境（NODE_PATH）、作業場所の tools/ の順に探す。対象のプロジェクトに依存を足さない。
export function loadPlaywright(work) {
  const bases = [join(process.cwd(), 'package.json')];
  if (work) bases.push(join(work, 'tools', 'package.json'));
  for (const base of bases) {
    try {
      const req = createRequire(base);
      const pw = req('playwright');
      let version = 'unknown';
      try { version = req('playwright/package.json').version; } catch { /* 版が読めなくても使える */ }
      return { ...pw, version };
    } catch { /* 次の場所を探す */ }
  }
  return null;
}

export const readSession = (work) => {
  const path = join(work, 'browser.json');
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8'));
};

export const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

export async function responding(cdpUrl, ms = 3000) {
  try {
    const res = await fetch(`${cdpUrl}/json/version`, { signal: AbortSignal.timeout(ms) });
    const v = await res.json();
    return { ok: true, browser: v.Browser };
  } catch { return { ok: false }; }
}

async function start(work, { headed, url }) {
  const existing = readSession(work);
  if (existing && alive(existing.pid)) out({ ok: false, error: '前に起動したブラウザが動いている。stop で止めてから起動する', pid: existing.pid }, 2);
  if (headed && process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    out({ ok: false, error: '画面のある環境でない（DISPLAY も WAYLAND_DISPLAY もない）。利用者がログインするブラウザを開けない' }, 3);
  }
  const pw = loadPlaywright(work);
  if (!pw) out({ ok: false, error: 'Playwright がプロジェクトにも環境にも作業場所の tools/ にもない' }, 2);
  const executable = process.env.AJIMI_CHROMIUM ?? pw.chromium.executablePath();
  if (!existsSync(executable)) out({ ok: false, error: `Chromium がない: ${executable}（npx playwright install chromium で取得する）` }, 2);

  const profileDir = mkdtempSync(join(tmpdir(), 'ajimi-profile-'));
  const args = [
    `--user-data-dir=${profileDir}`,
    '--remote-debugging-address=127.0.0.1',
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--password-store=basic', // パスワードの保存を OS の鍵束に持ち出さない
    '--no-sandbox', // Playwright の既定と同じ
    ...(headed ? [] : ['--headless', '--hide-scrollbars', '--mute-audio']),
    url ?? 'about:blank',
  ];
  const log = openSync(join(work, 'browser.log'), 'a');
  // detached で、ブラウザを自分のプロセスグループの先頭にする。止めるときはグループごと止める
  const child = spawn(executable, args, { detached: true, stdio: ['ignore', log, log] });
  child.unref();
  const pid = child.pid;
  writeFileSync(join(work, 'browser.pid'), String(pid));

  const portFile = join(profileDir, 'DevToolsActivePort');
  for (const end = Date.now() + 20_000; Date.now() < end && !existsSync(portFile) && alive(pid);) await sleep(100);
  if (!existsSync(portFile)) {
    try { process.kill(-pid, 'SIGKILL'); } catch { /* もう止まっている */ }
    rmSync(profileDir, { recursive: true, force: true });
    out({ ok: false, error: 'ブラウザが起動しなかった。browser.log の末尾を読む', log: join(work, 'browser.log') }, 2);
  }
  await sleep(100); // ポートの番号が書き終わるのを待つ
  const port = Number(readFileSync(portFile, 'utf8').split('\n')[0]);
  const cdpUrl = `http://127.0.0.1:${port}`;
  const r = await responding(cdpUrl, 10_000);
  const session = { pid, cdpUrl, profileDir, headless: !headed, browser: r.browser ?? null, startedAt: new Date().toISOString() };
  writeFileSync(join(work, 'browser.json'), JSON.stringify(session, null, 2));
  out({ ok: r.ok, ...session }, r.ok ? 0 : 1);
}

async function status(work) {
  const s = readSession(work);
  if (!s) out({ ok: false, running: false, error: 'browser.json がない（起動していないか、止めた後）' }, 1);
  const a = alive(s.pid);
  const r = a ? await responding(s.cdpUrl) : { ok: false };
  out({ ok: a && r.ok, pid: s.pid, alive: a, responding: r.ok, browser: r.browser ?? null, headless: s.headless }, a && r.ok ? 0 : 1);
}

async function pages(work) {
  const s = readSession(work);
  if (!s) out({ ok: false, error: 'browser.json がない' }, 1);
  try {
    const res = await fetch(`${s.cdpUrl}/json/list`, { signal: AbortSignal.timeout(3000) });
    const list = (await res.json()).filter((t) => t.type === 'page');
    // クエリと # の後ろには、トークンが入ることがあるので出さない
    const strip = (u) => { try { const x = new URL(u); return x.origin === 'null' ? `${x.protocol}${x.pathname}` : `${x.origin}${x.pathname}`; } catch { return u.split(/[?#]/)[0]; } };
    out({ ok: true, pages: list.map((t) => ({ url: strip(t.url), title: t.title })) });
  } catch { out({ ok: false, error: 'ブラウザが応答しない' }, 1); }
}

async function stop(work) {
  const s = readSession(work);
  const pidFile = join(work, 'browser.pid');
  const pid = s?.pid ?? (existsSync(pidFile) ? Number(readFileSync(pidFile, 'utf8')) : null);
  let stopped = true;
  if (pid && alive(pid)) {
    try { process.kill(-pid, 'SIGTERM'); } catch { try { process.kill(pid, 'SIGTERM'); } catch { /* もう止まっている */ } }
    for (const end = Date.now() + 5000; Date.now() < end && alive(pid);) await sleep(100);
    if (alive(pid)) { try { process.kill(-pid, 'SIGKILL'); } catch { /* もう止まっている */ } await sleep(500); }
    stopped = !alive(pid);
  }
  let profileRemoved = true;
  if (s?.profileDir) {
    for (let i = 0; i < 10 && existsSync(s.profileDir); i += 1) {
      try { rmSync(s.profileDir, { recursive: true, force: true }); } catch { await sleep(200); }
    }
    profileRemoved = !existsSync(s.profileDir);
  }
  if (stopped && profileRemoved) {
    for (const f of [join(work, 'browser.json'), pidFile]) if (existsSync(f)) unlinkSync(f);
  }
  out({ ok: stopped && profileRemoved, pid, stopped, profileDir: s?.profileDir ?? null, profileRemoved }, stopped && profileRemoved ? 0 : 1);
}

// シンボリックリンクを通るパス（macOS の /var → /private/var など）でも、直接の実行と分かるよう実際のパスで比べる
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2);
  const opt = (name) => { const i = argv.indexOf(name); return i === -1 ? undefined : argv[i + 1]; };
  const cmd = argv[0];
  const work = opt('--work') ?? process.env.WORK;
  if (!work || !existsSync(work)) out({ ok: false, error: '--work に、ある作業場所を渡す' }, 2);
  const w = resolve(work);
  if (cmd === 'start') await start(w, { headed: argv.includes('--headed'), url: opt('--url') });
  else if (cmd === 'status') await status(w);
  else if (cmd === 'pages') await pages(w);
  else if (cmd === 'stop') await stop(w);
  else out({ ok: false, error: '使い方: node browser.mjs start|status|pages|stop --work <作業場所> [--headed] [--url <URL>]' }, 2);
}
