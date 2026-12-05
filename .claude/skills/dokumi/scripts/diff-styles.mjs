#!/usr/bin/env node
// ベースと作業ツリーで書き出した計算後のスタイル（getComputedStyle の値）を比べ、
// 変わった要素とプロパティを一覧にする。書き出し方は references/proving.md の「計算後のスタイルを比べる」。
//
// 使い方: node diff-styles.mjs <base.json> <head.json> [--md]
//   入力の形: { "<状態>/<テーマ>": { "<要素の名前>": { "<プロパティ>": "<値>", ... }, ... }, ... }
//   --md: JSON の代わりに、差分の表（Markdown）を出す。
// 終了コード: 0 = 差分なし, 1 = 差分あり（スクリプトの失敗ではない）, 2 = 入力を読めなかった・何も比べられなかった
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('--'));
const md = args.includes('--md');

const fail = (message) => {
  console.log(JSON.stringify({ error: message }, null, 2));
  process.exit(2);
};
if (files.length !== 2) fail('使い方: node diff-styles.mjs <base.json> <head.json> [--md]');

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const load = (path) => {
  let data;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    fail(`読めません: ${path}: ${error.message}`);
  }
  if (!isObject(data)) fail(`形が違います（{ "<状態>/<テーマ>": { "<要素>": { "<プロパティ>": "<値>" } } }）: ${path}`);
  for (const [snapshot, elements] of Object.entries(data)) {
    if (!isObject(elements)) fail(`形が違います（${snapshot} が要素の一覧ではない）: ${path}`);
    for (const [element, props] of Object.entries(elements)) {
      if (!isObject(props)) fail(`形が違います（${snapshot} の ${element} がプロパティの一覧ではない）: ${path}`);
    }
  }
  return data;
};
const base = load(files[0]);
const head = load(files[1]);

const diffs = [];
const missingElements = [];
const missingSnapshots = [];
let elements = 0;
let properties = 0;

for (const snapshot of [...new Set([...Object.keys(base), ...Object.keys(head)])]) {
  if (!(snapshot in base) || !(snapshot in head)) {
    missingSnapshots.push({ snapshot, only: snapshot in base ? 'base' : 'head' });
    continue;
  }
  const b = base[snapshot];
  const h = head[snapshot];
  for (const element of [...new Set([...Object.keys(b), ...Object.keys(h)])]) {
    if (!(element in b) || !(element in h)) {
      missingElements.push({ snapshot, element, only: element in b ? 'base' : 'head' });
      continue;
    }
    elements += 1;
    for (const property of [...new Set([...Object.keys(b[element]), ...Object.keys(h[element])])]) {
      properties += 1;
      const bv = b[element][property] ?? null;
      const hv = h[element][property] ?? null;
      if (bv !== hv) diffs.push({ snapshot, element, property, base: bv, head: hv });
    }
  }
}

// 比べた要素が 0 なら「差分なし」は何も示さない。書き出しの誤り（状態や要素の名前の食い違い）として止める
if (elements === 0) fail('比べられた要素が 0 件です。両方の書き出しで、状態・テーマ・要素の名前がそろっているかを確かめてください');

// 同じ要素・プロパティ・値の変化を、状態とテーマをまたいで 1 行にまとめる（表を読むのはこちら）
const grouped = [];
for (const d of diffs) {
  const same = grouped.find((g) => g.element === d.element && g.property === d.property && g.base === d.base && g.head === d.head);
  if (same) same.snapshots.push(d.snapshot);
  else grouped.push({ element: d.element, property: d.property, base: d.base, head: d.head, snapshots: [d.snapshot] });
}

const changed = diffs.length > 0 || missingElements.length > 0 || missingSnapshots.length > 0;
const result = { compared: { snapshots: Object.keys(base).filter((s) => s in head).length, elements, properties }, grouped, diffs, missingElements, missingSnapshots };

if (md) {
  const cell = (v) => (v === null ? '（なし）' : `\`${String(v).replaceAll('|', '\\|')}\``);
  const lines = [`比べた範囲: 状態とテーマ ${result.compared.snapshots} 組、要素 ${elements} 件、プロパティ ${properties} 件`, ''];
  if (grouped.length) {
    lines.push('| 要素 | プロパティ | ベース | 作業ツリー | 状態/テーマ |', '|---|---|---|---|---|');
    for (const g of grouped) lines.push(`| ${g.element} | ${g.property} | ${cell(g.base)} | ${cell(g.head)} | ${g.snapshots.join(', ')} |`);
  } else {
    lines.push('計算後のスタイルの差分なし');
  }
  for (const m of missingElements) lines.push(`- 片方にしかない要素: ${m.snapshot} の ${m.element}（${m.only === 'base' ? 'ベース' : '作業ツリー'}だけ）`);
  for (const m of missingSnapshots) lines.push(`- 片方にしかない状態/テーマ: ${m.snapshot}（${m.only === 'base' ? 'ベース' : '作業ツリー'}だけ）`);
  console.log(lines.join('\n'));
} else {
  console.log(JSON.stringify(result, null, 2));
}
process.exit(changed ? 1 : 0);
