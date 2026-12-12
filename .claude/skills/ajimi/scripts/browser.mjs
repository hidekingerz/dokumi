#!/usr/bin/env node
// ajimi のブラウザを、使い捨てのプロファイルで起動し、開いたままにする。確認スクリプト（runner.mjs）は、起動中のブラウザにつないで操作する。
// ログインは、このブラウザで利用者がする。ajimi はログイン画面に何も入力しない。
// 使い方:
//   node browser.mjs start  --work <作業場所> [--headed] [--url <開く URL>] [--extension <拡張機能のフォルダー> ...]
//                                                 --extension は manifest.json のあるフォルダー（ビルドした dist/ など）。複数渡せる。
//                                                 Playwright 同梱の Chromium に --load-extension で読み込み、ID を browser.json の extensions に書く
//   node browser.mjs start  --work <作業場所> --attach [--url <開く URL>]
//                                                 正規の Chrome を、リモートデバッグなしで使い捨てのプロファイルで開く。利用者がログインし、
//                                                 chrome://inspect/#remote-debugging でリモートデバッグを許可した後に connect を呼ぶ
//   node browser.mjs connect --work <作業場所>    start --attach で開いた Chrome の接続先（プロファイルの DevToolsActivePort）を browser.json に書く
//   node browser.mjs status --work <作業場所>     プロセスがあるか、応答するか
//   node browser.mjs pages  --work <作業場所>     開いているタブの URL（クエリと # の後ろを除く）と題名。ログインの後の画面に届いたかを確かめる
//   node browser.mjs stop   --work <作業場所>     プロセスグループごと止め、使い捨てのプロファイルを消す
// 書くファイル: <作業場所>/browser.pid（ブラウザの PID。プロセスグループの先頭）、<作業場所>/browser.json（接続先とプロファイルの場所）、
//               <作業場所>/browser.log（ブラウザの出力）。プロファイルは mktemp と同じ形で一時ディレクトリに作り、stop で消す。
// プロセスのコマンドラインや環境変数は表示しない。出力は JSON。
// 終了コード: 0 = 成功、1 = 求めた状態にならなかった（応答しない、プロファイルを消せない、まだ許可されていない）、2 = 実行の失敗、
//            3 = 画面のある環境でないので headed で開けない。
// --attach が要る理由: Google の OAuth など一部の認証は、--remote-debugging-port を付けて起動したブラウザでのログインを
// 「安全でない可能性があります」で拒む（Playwright 同梱の Chromium でも、正規の Chrome でも、--no-sandbox を外しても同じ）。
// リモートデバッグなしで起動してログインし、その後で利用者が許可すれば、ログインを保ったままつなげる（Chrome 144 以降）。
// この形では、プログラムが接続するたびに Chrome が利用者に許可を求める。/json/version と /json/list は応答しない。
// --extension が要る理由: 拡張機能は、起動のときに --load-extension で読み込むしかない。正規の Google Chrome（137 以降）と Edge は
// この引数を受け付けないので、Playwright 同梱の Chromium で起動する。--attach（正規の Chrome）とは組み合わせない。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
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

// 拡張機能の ID。Chromium の決まりで、manifest.json に key があればその公開鍵から、なければ読み込んだフォルダーの絶対パスから作る。
// SHA-256 の先頭 16 バイトを 16 進にし、0-f を a-p に置き換えたもの
export function extensionId(dir, manifest) {
  const source = manifest?.key ? Buffer.from(manifest.key, 'base64') : Buffer.from(dir);
  return [...createHash('sha256').update(source).digest('hex').slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

// --extension に渡されたフォルダーを確かめ、読み込む形（絶対パス、manifest の名前と版、ID の見込み）にする
export function readExtension(path) {
  if (!existsSync(path) || !statSync(path).isDirectory()) return { error: `拡張機能のフォルダーがない: ${path}` };
  const dir = realpathSync(path);
  const manifestPath = join(dir, 'manifest.json');
  if (!existsSync(manifestPath)) return { error: `manifest.json がない: ${dir}（ビルドした出力のフォルダーを渡す）` };
  let manifest;
  try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch { return { error: `manifest.json が JSON でない: ${manifestPath}` }; }
  if (dir.includes(',')) return { error: `フォルダーのパスに , がある（--load-extension で区切りと読まれる）: ${dir}` };
  return { dir, name: basename(dir), manifestName: manifest.name ?? null, version: manifest.version ?? null, id: extensionId(dir, manifest) };
}

// 起動したブラウザで、拡張機能の manifest.json を開いて、ID が合っているかを確かめる。合わなければ、動いている拡張機能の中から名前と版で探す
async function verifyExtensions(pw, cdpUrl, extensions) {
  const browser = await pw.chromium.connectOverCDP(cdpUrl, { timeout: 15_000 });
  try {
    const context = browser.contexts()[0];
    const page = await context.newPage();
    const readManifest = async (id) => {
      try {
        await page.goto(`chrome-extension://${id}/manifest.json`, { timeout: 5000 });
        return JSON.parse(await page.locator('body').innerText({ timeout: 5000 }));
      } catch { return null; }
    };
    const same = (m, e) => m && m.name === e.manifestName && m.version === e.version;
    let others = null;
    for (const e of extensions) {
      e.verified = same(await readManifest(e.id), e);
      if (e.verified) continue;
      if (!others) {
        const cdp = await browser.newBrowserCDPSession();
        const { targetInfos } = await cdp.send('Target.getTargets');
        others = [...new Set(targetInfos.map((t) => /^chrome-extension:\/\/([a-p]{32})\//.exec(t.url)?.[1]).filter(Boolean))];
      }
      for (const id of others) {
        if (same(await readManifest(id), e)) { e.id = id; e.verified = true; break; }
      }
    }
    await page.close().catch(() => {});
  } finally {
    await browser.close(); // つないだだけなので、ブラウザは閉じない（接続を切る）
  }
  return extensions;
}

export const readSession = (work) => {
  const path = join(work, 'browser.json');
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8'));
};

export const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

export async function responding(cdpUrl, ms = 3000) {
  // start --attach の接続先（ws://…/devtools/browser/<id>）は /json/version が応答しない。
  // CDP のセッションを張ると、そのたびに利用者の許可が要るので、ポートに TCP でつながるかだけを確かめる
  if (cdpUrl?.startsWith('ws://')) {
    const { port, hostname } = new URL(cdpUrl);
    const net = await import('node:net');
    const ok = await new Promise((r) => {
      const sock = net.connect(Number(port), hostname, () => { sock.destroy(); r(true); });
      sock.on('error', () => r(false));
      sock.setTimeout(ms, () => { sock.destroy(); r(false); });
    });
    return { ok, browser: null };
  }
  try {
    const res = await fetch(`${cdpUrl}/json/version`, { signal: AbortSignal.timeout(ms) });
    const v = await res.json();
    return { ok: true, browser: v.Browser };
  } catch { return { ok: false }; }
}

async function start(work, { headed, url, extensions: extensionPaths = [] }) {
  const existing = readSession(work);
  if (existing && alive(existing.pid)) out({ ok: false, error: '前に起動したブラウザが動いている。stop で止めてから起動する', pid: existing.pid }, 2);
  const extensions = [];
  for (const path of extensionPaths) {
    const e = readExtension(resolve(path));
    if (e.error) out({ ok: false, error: e.error }, 2);
    extensions.push(e);
  }
  const names = extensions.map((e) => e.name);
  if (new Set(names).size !== names.length) out({ ok: false, error: `拡張機能のフォルダーの名前が重なっている（${names.join('、')}）。{extension:<名前>} で選べないので、名前の違うフォルダーに写して渡す` }, 2);
  if (headed && process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    out({ ok: false, error: '画面のある環境でない（DISPLAY も WAYLAND_DISPLAY もない）。利用者がログインするブラウザを開けない' }, 3);
  }
  const pw = loadPlaywright(work);
  if (!pw) out({ ok: false, error: 'Playwright がプロジェクトにも環境にも作業場所の tools/ にもない' }, 2);
  // 拡張機能を読み込むときは、Playwright 同梱の Chromium に限る（AJIMI_CHROMIUM で正規の Chrome を指すと、--load-extension が効かない版がある）
  const executable = (extensions.length ? null : process.env.AJIMI_CHROMIUM) ?? pw.chromium.executablePath();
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
    // 渡した拡張機能だけを読み込む。ヘッドレス（新しい形）でも動く
    ...(extensions.length ? [`--disable-extensions-except=${extensions.map((e) => e.dir).join(',')}`, `--load-extension=${extensions.map((e) => e.dir).join(',')}`] : []),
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
  if (r.ok && extensions.length) {
    try { await verifyExtensions(pw, cdpUrl, extensions); } catch { for (const e of extensions) e.verified = false; }
  }
  const session = { pid, cdpUrl, profileDir, headless: !headed, browser: r.browser ?? null, ...(extensions.length ? { extensions } : {}), startedAt: new Date().toISOString() };
  writeFileSync(join(work, 'browser.json'), JSON.stringify(session, null, 2));
  const loaded = extensions.every((e) => e.verified);
  out({ ok: r.ok && loaded, ...session, ...(loaded ? {} : { error: '拡張機能を読み込めたことを確かめられなかった（manifest.json が開けない）。browser.log の末尾を読む' }) }, r.ok && loaded ? 0 : 1);
}

// 正規の Chrome の場所。AJIMI_CHROME で指定できる
function findChrome() {
  if (process.env.AJIMI_CHROME) return process.env.AJIMI_CHROME;
  const candidates = {
    darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/opt/google/chrome/chrome'],
    win32: [join(process.env.PROGRAMFILES ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')],
  }[process.platform] ?? [];
  return candidates.find((c) => existsSync(c)) ?? null;
}

async function attach(work, { url }) {
  const existing = readSession(work);
  if (existing && alive(existing.pid)) out({ ok: false, error: '前に起動したブラウザが動いている。stop で止めてから起動する', pid: existing.pid }, 2);
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    out({ ok: false, error: '画面のある環境でない（DISPLAY も WAYLAND_DISPLAY もない）。利用者がログインするブラウザを開けない' }, 3);
  }
  const executable = findChrome();
  if (!executable) out({ ok: false, error: '正規の Google Chrome が見つからない（AJIMI_CHROME で場所を指定する）' }, 2);
  const profileDir = mkdtempSync(join(tmpdir(), 'ajimi-profile-'));
  // リモートデバッグの引数を付けない。付けると、Google の OAuth などがログインを拒む
  const args = [`--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check', '--disable-sync', '--password-store=basic', url ?? 'about:blank'];
  const log = openSync(join(work, 'browser.log'), 'a');
  const child = spawn(executable, args, { detached: true, stdio: ['ignore', log, log] });
  child.unref();
  const pid = child.pid;
  writeFileSync(join(work, 'browser.pid'), String(pid));
  await sleep(1500);
  if (!alive(pid)) {
    rmSync(profileDir, { recursive: true, force: true });
    out({ ok: false, error: 'Chrome が起動しなかった。browser.log の末尾を読む', log: join(work, 'browser.log') }, 2);
  }
  const session = { pid, cdpUrl: null, profileDir, headless: false, mode: 'attach', browser: null, startedAt: new Date().toISOString() };
  writeFileSync(join(work, 'browser.json'), JSON.stringify(session, null, 2));
  out({
    ok: true, ...session,
    next: '利用者に、開いた Chrome でログインし、同じウィンドウで chrome://inspect/#remote-debugging を開いてリモートデバッグを許可してもらう。終わったら connect を呼ぶ',
  });
}

async function connect(work) {
  const s = readSession(work);
  if (!s || s.mode !== 'attach') out({ ok: false, error: 'start --attach で開いたブラウザがない' }, 2);
  if (!alive(s.pid)) out({ ok: false, error: 'start --attach で開いた Chrome が動いていない（利用者が閉じた）。stop の後、起動し直す' }, 1);
  const portFile = join(s.profileDir, 'DevToolsActivePort');
  if (!existsSync(portFile)) {
    out({ ok: false, error: 'まだリモートデバッグが許可されていない。利用者に chrome://inspect/#remote-debugging で許可してもらってから、もう一度 connect を呼ぶ' }, 1);
  }
  const [port, path] = readFileSync(portFile, 'utf8').split('\n');
  if (!/^\d+$/.test(port ?? '') || !path?.startsWith('/devtools/browser/')) out({ ok: false, error: 'DevToolsActivePort の中身が読めない' }, 1);
  const cdpUrl = `ws://127.0.0.1:${port}${path.trim()}`;
  const r = await responding(cdpUrl);
  const session = { ...s, cdpUrl, connectedAt: new Date().toISOString() };
  writeFileSync(join(work, 'browser.json'), JSON.stringify(session, null, 2));
  out({ ok: r.ok, ...session, note: 'この形では、プログラムが接続するたびに Chrome が利用者に許可を求める。確認スクリプトは 1 回の実行で 1 回だけつなぐ' }, r.ok ? 0 : 1);
}

async function status(work) {
  const s = readSession(work);
  if (!s) out({ ok: false, running: false, error: 'browser.json がない（起動していないか、止めた後）' }, 1);
  const a = alive(s.pid);
  if (s.mode === 'attach' && !s.cdpUrl) {
    out({ ok: false, pid: s.pid, alive: a, responding: false, mode: 'attach', error: 'まだ connect していない（利用者のログインとリモートデバッグの許可を待っている）' }, 1);
  }
  const r = a ? await responding(s.cdpUrl) : { ok: false };
  out({ ok: a && r.ok, pid: s.pid, alive: a, responding: r.ok, browser: r.browser ?? null, headless: s.headless, mode: s.mode ?? 'launch',
    ...(s.extensions ? { extensions: s.extensions.map(({ name, id, manifestName, version, verified }) => ({ name, id, manifestName, version, verified })) } : {}) }, a && r.ok ? 0 : 1);
}

async function pages(work) {
  const s = readSession(work);
  if (!s) out({ ok: false, error: 'browser.json がない' }, 1);
  if (s.mode === 'attach') {
    out({ ok: false, error: 'start --attach の形では /json/list が応答せず、CDP でつなぐと利用者の許可が要るので、タブを読まない。ログインできたかは利用者に尋ね、確認スクリプトの isLoggedOut で確かめる' }, 1);
  }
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
  const opts = (name) => argv.flatMap((a, i) => (a === name ? [argv[i + 1]] : []));
  const cmd = argv[0];
  const work = opt('--work') ?? process.env.WORK;
  if (!work || !existsSync(work)) out({ ok: false, error: '--work に、ある作業場所を渡す' }, 2);
  const w = resolve(work);
  const extensions = opts('--extension');
  if (extensions.some((e) => !e || e.startsWith('--'))) out({ ok: false, error: '--extension の後に、拡張機能のフォルダーを渡す' }, 2);
  if (cmd === 'start' && argv.includes('--attach') && extensions.length) out({ ok: false, error: '--attach（正規の Chrome）では拡張機能を読み込めない。--extension は --attach なしで使う' }, 2);
  if (cmd === 'start' && argv.includes('--attach')) await attach(w, { url: opt('--url') });
  else if (cmd === 'start') await start(w, { headed: argv.includes('--headed'), url: opt('--url'), extensions });
  else if (cmd === 'connect') await connect(w);
  else if (cmd === 'status') await status(w);
  else if (cmd === 'pages') await pages(w);
  else if (cmd === 'stop') await stop(w);
  else out({ ok: false, error: '使い方: node browser.mjs start|connect|status|pages|stop --work <作業場所> [--headed | --attach] [--url <URL>] [--extension <フォルダー> ...]' }, 2);
}
