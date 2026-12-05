#!/usr/bin/env node
// ajimi の items.json と result.json を、schemas/ の JSON Schema と、スキーマでは書けない決まりで確かめる。依存はない。
// 使い方:
//   node validate.mjs items <items.json>                     項目の一覧を確かめる
//   node validate.mjs result <result.json> [--items <items.json>]
//                                                             1 回の結果を確かめる。--items を渡すと、項目と範囲の突き合わせもする
//   node validate.mjs summary <items.json>                    分類（CRUD と外への影響）ごとの件数を出す（範囲を選んでもらうとき）
//   node validate.mjs hash <file>                             中身のハッシュ（sha256:<16 進>）を出す
// 出力は JSON。終了コード: 0 = 合う、1 = 合わない、2 = 実行の失敗（ファイルがない、JSON でない、引数の誤り）。
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const schemaDir = join(here, '..', 'schemas');
const die = (message) => { process.stdout.write(`${JSON.stringify({ ok: false, error: message })}\n`); process.exit(2); };
const readJson = (path) => {
  let text;
  try { text = readFileSync(path, 'utf8'); } catch { die(`読めない: ${path}`); }
  try { return JSON.parse(text); } catch (e) { die(`JSON として読めない: ${path}: ${e.message}`); }
};
export const hashFile = (path) => `sha256:${createHash('sha256').update(readFileSync(path)).digest('hex')}`;

// JSON Schema（2020-12）のうち、schemas/ で使っているキーワードだけを扱う。format は見ない。
export function validateSchema(schema, value) {
  const errors = [];
  const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
  const isType = (v, t) => (t === 'number' ? typeof v === 'number' : t === 'integer' ? Number.isInteger(v) : typeOf(v) === t);
  const resolveRef = (ref) => {
    if (!ref.startsWith('#/')) throw new Error(`扱えない $ref: ${ref}`);
    return ref.slice(2).split('/').reduce((s, k) => s[k], schema);
  };
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const check = (s, v, path, out) => {
    if (s.$ref) check(resolveRef(s.$ref), v, path, out);
    if (s.type) {
      const types = [].concat(s.type);
      if (!types.some((t) => isType(v, t))) { out.push(`${path}: 型が ${types.join(' か ')} でない（${typeOf(v)}）`); return; }
    }
    if ('const' in s && !equal(s.const, v)) out.push(`${path}: ${JSON.stringify(s.const)} でない（${JSON.stringify(v)}）`);
    if (s.enum && !s.enum.some((e) => equal(e, v))) out.push(`${path}: ${s.enum.join(' / ')} のどれでもない（${JSON.stringify(v)}）`);
    if (typeof v === 'string') {
      if (s.minLength !== undefined && v.length < s.minLength) out.push(`${path}: 空`);
      if (s.pattern && !new RegExp(s.pattern, 'u').test(v)) out.push(`${path}: 形が ${s.pattern} に合わない（${v}）`);
    }
    if (typeof v === 'number' && s.minimum !== undefined && v < s.minimum) out.push(`${path}: ${s.minimum} より小さい`);
    if (Array.isArray(v)) {
      if (s.minItems !== undefined && v.length < s.minItems) out.push(`${path}: ${s.minItems} 件より少ない`);
      if (s.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) out.push(`${path}: 重複がある`);
      if (s.items) v.forEach((x, i) => check(s.items, x, `${path}[${i}]`, out));
    }
    if (typeOf(v) === 'object') {
      for (const k of s.required ?? []) if (!(k in v)) out.push(`${path}: ${k} がない`);
      for (const [k, sub] of Object.entries(s.properties ?? {})) if (k in v) check(sub, v[k], `${path}.${k}`, out);
      if (s.additionalProperties === false) {
        for (const k of Object.keys(v)) if (!(k in (s.properties ?? {}))) out.push(`${path}: 決まっていない項目 ${k}`);
      }
    }
    const passes = (sub) => { const o = []; check(sub, v, path, o); return o.length === 0; };
    if (s.anyOf && !s.anyOf.some(passes)) out.push(`${path}: anyOf のどれにも合わない`);
    for (const sub of s.allOf ?? []) check(sub, v, path, out);
    if (s.not && passes(s.not)) out.push(`${path}: not に合ってしまう`);
    if (s.if && passes(s.if)) { if (s.then) check(s.then, v, path, out); } else if (s.if && s.else) check(s.else, v, path, out);
  };
  check(schema, value, '$', errors);
  return errors;
}

const RANK = { R: 0, C: 1, U: 2, D: 3 };
const strongest = (list) => list.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'R');

// スキーマでは書けない、items.json の決まり。
export function checkItems(doc) {
  const errors = [];
  const ids = new Set();
  const sourceIds = new Set((doc.sources ?? []).map((s) => s.id));
  for (const item of doc.items ?? []) {
    if (ids.has(item.id)) errors.push(`${item.id}: id が重複している`);
    ids.add(item.id);
    const steps = item.steps ?? [];
    steps.forEach((s, i) => { if (s.n !== i + 1) errors.push(`${item.id}: 手順の番号が 1 から順でない（${i + 1} 番目が ${s.n}）`); });
    const want = strongest(steps.map((s) => s.crud));
    if (steps.length && item.crud !== want) errors.push(`${item.id}: crud は手順の中で一番強い ${want} にする（${item.crud}）`);
    const ext = steps.some((s) => s.external);
    if (steps.length && item.external !== ext) errors.push(`${item.id}: external は手順のどれかが true なら true（${item.external}）`);
    if (item.source && !sourceIds.has(item.source.sourceId)) errors.push(`${item.id}: source.sourceId ${item.source.sourceId} が sources にない`);
  }
  for (const u of doc.uncoveredSources ?? []) if (!sourceIds.has(u.sourceId)) errors.push(`uncoveredSources: sourceId ${u.sourceId} が sources にない`);
  return errors;
}

// 範囲に入るか。手順の全部が範囲の CRUD に入り、外への影響を伴う手順は範囲が external を許すときだけ。
export const inScope = (item, scope) =>
  item.steps.every((s) => scope.crud.includes(s.crud) && (!s.external || scope.external));

// スキーマでは書けない、result.json の決まり。items を渡すと、項目と範囲の突き合わせもする。
export function checkResult(doc, { items, itemsPath, resultDir } = {}) {
  const errors = [];
  const rOnly = doc.scope?.crud?.length === 1 && doc.scope.crud[0] === 'R';
  if (doc.driver?.name === 'chrome-devtools-mcp') {
    if (doc.guard !== 'none') errors.push('guard: chrome-devtools-mcp では通信を止められないので none にする');
    if ((doc.scripts ?? []).length) errors.push('scripts: chrome-devtools-mcp ではスクリプトが残らないので空にする');
  }
  if (doc.guard === 'enforced' && !rOnly) errors.push('guard: enforced は範囲が R だけの回だけ（C / U / D を含む回では通信を止めない）');
  if (doc.driver?.name === 'playwright' && rOnly && doc.guard !== 'enforced') errors.push('guard: Playwright で範囲が R だけの回は enforced にする');
  if (doc.startedAt && doc.finishedAt && Date.parse(doc.finishedAt) < Date.parse(doc.startedAt)) errors.push('finishedAt が startedAt より前');
  const conditions = new Set((doc.target?.conditions ?? []).map((c) => c.name));
  for (const r of doc.results ?? []) {
    const where = `${r.itemId}${r.condition ? `（${r.condition}）` : ''}`;
    if (r.condition && !conditions.has(r.condition)) errors.push(`${where}: condition が target.conditions にない`);
    if (r.status === 'pass' && (!r.steps.length || r.steps.some((s) => s.status !== 'pass'))) errors.push(`${where}: pass なのに合格でない手順がある（または手順がない）`);
    if (r.status === 'fail' && !r.steps.some((s) => s.status === 'fail') && !r.detail) errors.push(`${where}: fail なのに不合格の手順も理由（detail）もない`);
    if (r.status === 'out-of-scope' && r.steps.some((s) => s.status !== 'not-run')) errors.push(`${where}: 範囲外なのに実施した手順がある`);
    if (r.status === 'blocked' && !r.blockedRequests.length) errors.push(`${where}: blocked なのに blockedRequests が空`);
    if (r.blockedRequests.length && doc.guard !== 'enforced') errors.push(`${where}: 歯止めのない回（guard: none）に blockedRequests がある`);
    for (const b of r.blockedRequests) if (b.itemId !== r.itemId) errors.push(`${where}: blockedRequests の itemId が ${b.itemId}`);
    if (resultDir) for (const e of r.evidence) if (!existsSync(resolve(resultDir, e.path))) errors.push(`${where}: 証跡のファイルがない: ${e.path}`);
  }
  for (const a of doc.actions ?? []) {
    const want = strongest(a.requests.map((q) => ({ POST: 'C', PUT: 'U', PATCH: 'U', DELETE: 'D' })[q.method] ?? 'R'));
    if (a.crud !== want) errors.push(`actions[${a.seq}]: crud は通信から ${want} になる（${a.crud}）`);
  }
  if (items) {
    if (itemsPath && doc.itemsHash !== hashFile(itemsPath)) errors.push(`itemsHash が今の items.json と違う（一覧が流した後に変わった）`);
    const byId = new Map(items.items.map((i) => [i.id, i]));
    for (const r of doc.results ?? []) {
      const item = byId.get(r.itemId);
      if (!item) { errors.push(`${r.itemId}: items.json にない項目`); continue; }
      const scoped = inScope(item, doc.scope);
      if (!scoped && r.status !== 'out-of-scope') errors.push(`${r.itemId}: 範囲外（${item.crud}${item.external ? '、外への影響あり' : ''}）なのに ${r.status}。範囲外の項目は実施せず out-of-scope にする`);
      if (scoped && r.status === 'out-of-scope') errors.push(`${r.itemId}: 範囲内なのに out-of-scope`);
    }
    for (const item of items.items) if (!(doc.results ?? []).some((r) => r.itemId === item.id)) errors.push(`${item.id}: 結果がない（範囲外の項目も out-of-scope として載せる）`);
  }
  if (resultDir) for (const f of doc.axe?.files ?? []) if (!existsSync(resolve(resultDir, f))) errors.push(`axe: 結果のファイルがない: ${f}`);
  return errors;
}

export function summarize(doc) {
  const byCrud = { C: 0, R: 0, U: 0, D: 0 };
  let external = 0;
  for (const item of doc.items) { byCrud[item.crud] += 1; if (item.external) external += 1; }
  return { items: doc.items.length, byCrud, external, uncoveredSources: doc.uncoveredSources.length };
}

// シンボリックリンクを通るパス（macOS の /var → /private/var など）でも、直接の実行と分かるよう実際のパスで比べる
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [cmd, file, ...rest] = process.argv.slice(2);
  if (!cmd || !file) die('使い方: node validate.mjs items|result|summary|hash <file> [--items <items.json>]');
  if (cmd === 'hash') {
    if (!existsSync(file)) die(`ない: ${file}`);
    process.stdout.write(`${hashFile(file)}\n`);
    process.exit(0);
  }
  const doc = readJson(file);
  const schema = (name) => readJson(join(schemaDir, `${name}.schema.json`));
  let errors;
  if (cmd === 'items' || cmd === 'summary') {
    errors = [...validateSchema(schema('items'), doc), ...(Array.isArray(doc.items) ? checkItems(doc) : [])];
    if (cmd === 'summary' && errors.length === 0) {
      process.stdout.write(`${JSON.stringify({ ok: true, ...summarize(doc) }, null, 2)}\n`);
      process.exit(0);
    }
  } else if (cmd === 'result') {
    const i = rest.indexOf('--items');
    const itemsPath = i === -1 ? null : rest[i + 1];
    const items = itemsPath ? readJson(itemsPath) : null;
    errors = validateSchema(schema('result'), doc);
    if (items) errors.push(...validateSchema(schema('items'), items).map((e) => `items.json ${e}`));
    if (errors.length === 0) errors = checkResult(doc, { items, itemsPath, resultDir: dirname(resolve(file)) });
  } else die(`知らないサブコマンド: ${cmd}`);
  process.stdout.write(`${JSON.stringify({ ok: errors.length === 0, file, errors }, null, 2)}\n`);
  process.exit(errors.length === 0 ? 0 : 1);
}
