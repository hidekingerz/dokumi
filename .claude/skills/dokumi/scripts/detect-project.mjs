#!/usr/bin/env node
// 検証対象プロジェクトの構成を調べ、dokumi の各段階で使うコマンドと適用可否を JSON で出力する。
// 使い方: node detect-project.mjs [--base <ref>] [--root <dir>] [--all]
//   --all: 差分ではなく、追跡済みと未追跡の全ファイルを対象にする（リポジトリ全体を検証するとき）。
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const root = opt('--root', process.cwd());
const git = (...a) => {
  try {
    return execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};

function resolveBase() {
  const asked = opt('--base', '');
  const candidates = asked ? [asked] : ['origin/main', 'origin/master', 'origin/develop', 'main', 'master'];
  for (const ref of candidates) {
    const mergeBase = git('merge-base', ref, 'HEAD');
    if (mergeBase) return { ref, mergeBase };
  }
  return { ref: asked || null, mergeBase: null };
}

const pkgPath = join(root, 'package.json');
if (!existsSync(pkgPath)) {
  console.log(JSON.stringify({ error: 'package.json が見つかりません。--root でフロントエンドのパッケージを指定してください。' }, null, 2));
  process.exit(1);
}
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const deps = { ...pkg.dependencies, ...pkg.devDependencies };
const scripts = pkg.scripts ?? {};
const has = (file) => existsSync(join(root, file));

const packageManager = has('pnpm-lock.yaml')
  ? 'pnpm'
  : has('yarn.lock')
    ? 'yarn'
    : has('bun.lock') || has('bun.lockb')
      ? 'bun'
      : 'npm';
const run = (name) => `${packageManager} run ${name}`;
const pickScript = (...names) => names.find((n) => scripts[n]);

const major = (range) => {
  const m = /(\d+)/.exec(range ?? '');
  return m ? Number(m[1]) : null;
};

const typecheckScript = pickScript('typecheck', 'type-check', 'check-types', 'tsc', 'check');
const lintScript = pickScript('lint', 'lint:check');
const testScript = pickScript('test:unit', 'test', 'unit');
const buildScript = pickScript('build');
const e2eScript = pickScript('test:e2e', 'e2e', 'playwright');
const devScript = pickScript('dev', 'start', 'serve', 'preview');

const commands = {
  typecheck: typecheckScript ? run(typecheckScript) : deps.typescript ? 'npx tsc --noEmit' : null,
  lint: lintScript ? run(lintScript) : null,
  test: testScript ? run(testScript) : null,
  build: buildScript ? run(buildScript) : null,
  e2e: e2eScript ? run(e2eScript) : null,
  dev: devScript ? run(devScript) : null,
};

const framework =
  ['next', 'nuxt', '@remix-run/react', 'astro', '@sveltejs/kit', 'react', 'vue', 'svelte', 'solid-js', 'preact'].find(
    (name) => deps[name],
  ) ?? null;

// プロジェクトが node_modules/.bin に Node.js を持っていれば、npm scripts と npx はそちらを使う。
function projectNodeVersion() {
  const local = join(root, 'node_modules', '.bin', 'node');
  if (!existsSync(local)) return null;
  try {
    return execFileSync(local, ['-p', 'process.versions.node'], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}
const localNode = projectNodeVersion();
const nodeVersion = localNode ?? process.versions.node;
const nodeMajor = Number(nodeVersion.split('.')[0]);
const vitestMajor = major(deps.vitest);
const jestMajor = major(deps.jest);
const usesVitePlus = Boolean(deps['vite-plus']);
const runner = vitestMajor || usesVitePlus ? 'vitest' : jestMajor ? 'jest' : null;

// プロジェクトが自分で決めたカバレッジの基準（しきい値）があるか。あればそれが「どこまでテストを求めるか」の基準になる。
function detectCoverage() {
  const configs = ['vitest.config.ts', 'vitest.config.mts', 'vitest.config.js', 'vitest.config.mjs', 'vite.config.ts', 'vite.config.mts',
    'vite.config.js', 'vite.config.mjs', 'jest.config.ts', 'jest.config.js', 'jest.config.mjs', 'jest.config.cjs', 'jest.config.json', '.nycrc', '.nycrc.json', '.c8rc.json'];
  let thresholdFile = null;
  for (const file of configs) {
    if (!has(file)) continue;
    const text = readFileSync(join(root, file), 'utf8');
    if (/\bthresholds?\s*:|coverageThreshold|"(?:check-coverage|branches|lines|functions|statements)"\s*:/.test(text)) {
      thresholdFile = file;
      break;
    }
  }
  if (!thresholdFile && pkg.jest?.coverageThreshold) thresholdFile = 'package.json (jest.coverageThreshold)';
  if (!thresholdFile && (pkg.c8?.['check-coverage'] || pkg.nyc?.['check-coverage'])) thresholdFile = 'package.json (c8 / nyc)';
  const script = pickScript('test:coverage', 'coverage', 'test:cov', 'test:ci');
  const provider = ['@vitest/coverage-v8', '@vitest/coverage-istanbul', 'c8', 'nyc'].find((name) => deps[name]) ?? (deps.jest ? 'jest' : null);
  let command = null;
  if (script) command = run(script);
  else if (thresholdFile && deps.vitest && provider) command = 'npx vitest run --coverage';
  else if (thresholdFile && deps.jest) command = 'npx jest --coverage';
  return {
    thresholdsConfigured: Boolean(thresholdFile),
    thresholdFile,
    provider,
    command,
    note: thresholdFile
      ? command
        ? 'しきい値が設定されている。段階 1 でこのコマンドを実行し、不合格なら blocker。'
        : 'しきい値は設定されているが、実行手段（カバレッジの provider かスクリプト）が見つからない。未実施として報告する。'
      : 'しきい値の設定なし。カバレッジはプロジェクトの条件ではない。',
  };
}
const coverage = detectCoverage();

const blockers = [];
if (nodeMajor < 24) blockers.push(`Node.js ${nodeVersion} で実行中（mutator は 24 以上が必要）`);
if (runner === 'vitest' && !usesVitePlus && vitestMajor < 5) blockers.push(`Vitest ${vitestMajor}（mutator は 5 が必要）`);
if (runner === 'jest') blockers.push('Jest は ESM モードのみの実験的対応のため既定では使わない');
if (!runner) blockers.push('Vitest も Jest も見つからない');

// Playwright はプロジェクトの依存になくても、環境に入っていれば段階 6 に使える。
function locatePlaywright() {
  if (deps['@playwright/test'] || deps.playwright || has('node_modules/playwright')) return 'project';
  try {
    // NODE_PATH やグローバルに入っているもの
    createRequire(import.meta.url).resolve('playwright');
    return 'environment';
  } catch {
    return null;
  }
}

// package.json の engines.node と、実行中の Node の食い違い。単純な範囲（26.x、^26、>=24）だけ判定する。
function checkEngines() {
  const range = pkg.engines?.node;
  if (!range) return null;
  const m = /^\s*(>=|\^|~)?\s*v?(\d+)(?:\.[\dx*]+)*\s*$/.exec(range);
  if (!m) return { node: range, satisfied: null, note: '範囲を判定できない。実行中の Node が合っているか確かめる。' };
  const want = Number(m[2]);
  const satisfied = m[1] === '>=' ? nodeMajor >= want : nodeMajor === want;
  return {
    node: range,
    satisfied,
    note: satisfied ? null : `プロジェクトの指定は Node ${range}、実行中は ${nodeVersion}。合わせられなければレポートに書く。`,
  };
}

const base = resolveBase();
const whole = args.includes('--all');
// 作業場所（SKILL.md の段階 0）。作業ツリーの外（.git の中）にあり、worktree ごとに分かれる。
const workDir = git('rev-parse', '--path-format=absolute', '--git-path', 'dokumi') || null;
// 検証自身の作業ファイルと、対象リポジトリに置かれたこのスキル自身は、変更に数えない。
// .dokumi/ は作業ツリーの中の一時置き場（再現テストなど）、.mutator/ は mutator が作る。
const ownFiles = /^(\.dokumi|\.mutator)\/|(^|\/)\.claude\/skills\/dokumi\//;
const changed = (
  whole
    ? [...git('ls-files').split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')]
    : base.mergeBase
      ? [...git('diff', '--name-only', base.mergeBase).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')]
      : []
).filter((f) => f && !ownFiles.test(f));
const uiPattern = /\.(tsx|jsx|vue|svelte|astro|css|scss|sass|less|html|mdx)$|(^|\/)(tailwind|postcss)\.config\./;
const testPattern = /(\.|\/)(test|spec)\.[cm]?[jt]sx?$|(^|\/)__tests__\//;

// スキルの試験用ファイルや、作業ツリーの中の一時置き場（.dokumi/）に残ったファイルのうち、テストらしい名前のもの。
// 一時置き場は使い終わったら消すので、ここにあるのは前の回の消し忘れか、作業場所を移す前の版の残り。
// プロジェクトのテストランナーは include を絞っていなければこれらも拾い、機械ゲートを落とす。
function testFilesUnder(dir, limit = 20) {
  const found = [];
  const walk = (rel) => {
    let entries;
    try {
      entries = readdirSync(join(root, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (found.length >= limit) return;
      const path = `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== '.git') walk(path);
      } else if (entry.isFile() && testPattern.test(path)) found.push(path);
    }
  };
  walk(dir);
  return found;
}
const testFilesUnderSkills = testFilesUnder('.claude/skills');
const testFilesUnderWork = testFilesUnder('.dokumi');

// デスクトップアプリ（Tauri、Electron）のウィンドウのサイズ。段階 6 で、そのサイズを viewport にして開く。
// フロントエンドのパッケージがリポジトリの一部でも見つかるよう、リポジトリの直下から探す。パスもリポジトリの直下からの相対。
// 値を静的に決められなかったものは、width / height を null にし、source を「未特定（場所）」にする。
function detectDesktop() {
  const top = git('rev-parse', '--show-toplevel') || root;
  const skip = /(^|\/)(node_modules|\.git|dist|build|target|out|\.dokumi|\.mutator)\//;
  let files = git('-C', top, 'ls-files', '--cached', '--others', '--exclude-standard').split('\n').filter(Boolean);
  if (files.length === 0) {
    const walk = (rel, depth) => {
      if (depth > 6) return;
      let entries;
      try {
        entries = readdirSync(join(top, rel), { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const path = rel ? `${rel}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          if (!skip.test(`${path}/`)) walk(path, depth + 1);
        } else if (entry.isFile()) files.push(path);
      }
    };
    walk('', 0);
  }
  files = files.filter((f) => !skip.test(f) && !ownFiles.test(f) && existsSync(join(top, f)));
  const read = (f) => readFileSync(join(top, f), 'utf8');
  const lineOf = (text, index) => text.slice(0, index).split('\n').length;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const windows = [];

  // Tauri: tauri.conf.json の app.windows（v2）か tauri.windows（v1）。width / height を省くと既定の 800×600。
  const tauriConfs = files.filter((f) => /(^|\/)tauri\.conf\.json$/.test(f));
  for (const file of tauriConfs) {
    let conf;
    try {
      conf = JSON.parse(read(file));
    } catch {
      windows.push({ label: null, width: null, height: null, minWidth: null, minHeight: null, source: `未特定（${file} を JSON として読めない）` });
      continue;
    }
    for (const w of conf.app?.windows ?? conf.tauri?.windows ?? []) {
      const defaulted = w.width === undefined || w.height === undefined;
      windows.push({
        label: w.label ?? 'main',
        width: num(w.width ?? 800),
        height: num(w.height ?? 600),
        minWidth: num(w.minWidth),
        minHeight: num(w.minHeight),
        source: defaulted ? `${file}（省いた値は Tauri の既定の 800×600）` : file,
      });
    }
  }
  // Tauri: Rust のコードで WebviewWindowBuilder（v1 は WindowBuilder）に .inner_size(w, h) を渡している箇所。
  const usesTauri = tauriConfs.length > 0 || Object.keys(deps).some((d) => d.startsWith('@tauri-apps/'));
  if (usesTauri) {
    for (const file of files.filter((f) => /(^|\/)src-tauri\/.*\.rs$/.test(f))) {
      const text = read(file);
      const builders = [...text.matchAll(/\b(?:WebviewWindowBuilder|WindowBuilder)::new\s*\(([^;]*?)\)/g)].map((m) => ({
        index: m.index,
        label: /"([^"]*)"/.exec(m[1])?.[1] ?? null,
      }));
      const size = (args) => {
        const m = /^\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*$/.exec(args);
        return m ? [Number(m[1]), Number(m[2])] : null;
      };
      for (const m of text.matchAll(/\.inner_size\s*\(([^)]*)\)/g)) {
        const owner = builders.filter((b) => b.index < m.index).at(-1);
        const next = builders.find((b) => b.index > m.index)?.index ?? text.length;
        const min = owner ? /\.min_inner_size\s*\(([^)]*)\)/.exec(text.slice(owner.index, next)) : null;
        const wh = size(m[1]);
        const minWh = min ? size(min[1]) : null;
        const at = `${file}:${lineOf(text, m.index)}`;
        windows.push({
          label: owner?.label ?? null,
          width: wh?.[0] ?? null,
          height: wh?.[1] ?? null,
          minWidth: minWh?.[0] ?? null,
          minHeight: minWh?.[1] ?? null,
          source: wh ? at : `未特定（${at} の .inner_size(${m[1].trim()})）`,
        });
      }
    }
  }
  // Electron: new BrowserWindow({ width, height })。width / height を省くと既定の 800×600。
  const usesElectron = Boolean(deps.electron);
  if (usesElectron) {
    for (const file of files.filter((f) => /\.[cm]?[jt]sx?$/.test(f) && !testPattern.test(f))) {
      const text = read(file);
      for (const m of text.matchAll(/(?:(?:const|let|var)\s+(\w+)\s*=\s*)?new\s+BrowserWindow\s*\(\s*(\{)?/g)) {
        const at = `${file}:${lineOf(text, m.index)}`;
        if (!m[2]) {
          windows.push({ label: m[1] ?? null, width: null, height: null, minWidth: null, minHeight: null, source: `未特定（${at} の引数がオブジェクトのリテラルではない）` });
          continue;
        }
        // 対応する閉じ括弧までを、ネストを数えて切り出す。
        let depth = 0;
        let end = m.index + m[0].length - 1;
        for (; end < text.length; end++) {
          if (text[end] === '{') depth++;
          else if (text[end] === '}' && --depth === 0) break;
        }
        const body = text.slice(m.index + m[0].length - 1, end + 1);
        const prop = (name) => {
          const v = new RegExp(`(?:^|[\\s,{])${name}\\s*:\\s*([^,}\\n]+)`).exec(body)?.[1].trim();
          return v === undefined ? undefined : /^\d+(?:\.\d+)?$/.test(v) ? Number(v) : null;
        };
        const [width, height] = [prop('width'), prop('height')];
        const unresolved = width === null || height === null;
        windows.push({
          label: m[1] ?? null,
          width: width === undefined ? 800 : width,
          height: height === undefined ? 600 : height,
          minWidth: prop('minWidth') ?? null,
          minHeight: prop('minHeight') ?? null,
          source: unresolved
            ? `未特定（${at} の width / height が数のリテラルではない）`
            : width === undefined || height === undefined
              ? `${at}（省いた値は Electron の既定の 800×600）`
              : at,
        });
      }
    }
  }
  const framework = usesTauri ? 'tauri' : usesElectron ? 'electron' : null;
  if (!framework) return null;
  return {
    framework,
    windows,
    note:
      windows.length === 0
        ? 'デスクトップアプリだが、ウィンドウのサイズを見つけられなかった。設定かコードで確かめ、段階 6 で使うサイズをレポートに書く。'
        : windows.some((w) => w.width === null || w.height === null)
          ? 'サイズを静的に決められなかったウィンドウがある（source が「未特定」）。コードを読んで値を決めるか、決められなければ段階 6 の「未確認」に書く。'
          : null,
  };
}
const desktop = detectDesktop();

// modern-web-guidance の legacy-scan（段階 7）を実行できるか。Node 22 以上と npx が要る。
// ネットワークに出られるかはここでは確かめない。段階 0 で実際に実行し、失敗すれば「未実施」にする。
// 対象は変更したソース（--all なら全ファイル）。テストと、スキル自身・作業ファイルは含めない。
function detectLegacyScan() {
  const minNode = 22;
  const pathNode = process.versions.node;
  let npx = null;
  try {
    npx = execFileSync('npx', ['--version'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 }).trim() || null;
  } catch {
    npx = null;
  }
  const reasons = [];
  if (Number(pathNode.split('.')[0]) < minNode) reasons.push(`PATH の Node.js が ${pathNode}（legacy-scan は ${minNode} 以上が必要）`);
  if (!npx) reasons.push('npx が見つからない');
  const targets = changed.filter((f) => /\.([cm]?[jt]sx?|vue|svelte|astro|html?|css|scss|sass|less)$/.test(f) && !testPattern.test(f));
  return {
    runnable: reasons.length === 0,
    reasons,
    npx,
    targets,
    command: 'DISABLE_TELEMETRY=1 npx -y modern-web-guidance@latest legacy-scan <dir> --json',
    note:
      reasons.length > 0
        ? '段階 7 の legacy-scan は「未実施」。依存は足さない。'
        : targets.length === 0
          ? '対象のソースがないので、legacy-scan は実行しない。'
          : '段階 0 で targets を作業場所に写して実行する。ネットワークに出られなければ「未実施」。',
  };
}
const legacyScan = detectLegacyScan();

console.log(
  JSON.stringify(
    {
      root,
      workDir,
      packageManager,
      framework,
      commands,
      base,
      node: nodeVersion,
      nodeSource: localNode ? 'node_modules/.bin/node（npm scripts と npx が使う）' : 'PATH',
      engines: checkEngines(),
      testRunner: runner,
      coverage,
      mutator: {
        eligible: blockers.length === 0,
        installed: Boolean(deps['@mizchi/mutator']),
        installedRange: deps['@mizchi/mutator'] ?? null,
        reasons: blockers,
      },
      playwrightInstalled: Boolean(deps['@playwright/test'] || deps.playwright),
      // project: プロジェクトの依存から読める / environment: 環境に入っているものを使える / null: どちらにもない
      playwrightAvailable: locatePlaywright(),
      // デスクトップアプリ（Tauri、Electron）なら、ウィンドウごとのサイズ。Web アプリなら null。段階 6 で使う。
      desktop,
      // 段階 7 の legacy-scan（modern-web-guidance）を実行できるかと、その対象。runnable が false なら「未実施」。
      legacyScan,
      interference: {
        testFilesUnderSkills,
        testFilesUnderWork,
        note:
          testFilesUnderSkills.length + testFilesUnderWork.length > 0
            ? 'テストらしい名前のファイルが .claude/skills か .dokumi（作業ツリーの中の一時置き場の残り）にある（各 20 件まで列挙）。プロジェクトのテストランナーや lint が拾うと、変更と無関係に機械ゲートが落ちる。段階 1 はこれらのパスを除いて実行する。'
            : null,
      },
      diff: {
        // whole: true なら差分ではなく全ファイルが対象（--all）。
        whole,
        files: changed.length,
        all: changed,
        touchesUi: changed.some((f) => uiPattern.test(f)),
        uiFiles: changed.filter((f) => uiPattern.test(f)),
        testFiles: changed.filter((f) => testPattern.test(f)),
        sourceFiles: changed.filter((f) => /\.[cm]?[jt]sx?$/.test(f) && !testPattern.test(f)),
      },
    },
    null,
    2,
  ),
);
