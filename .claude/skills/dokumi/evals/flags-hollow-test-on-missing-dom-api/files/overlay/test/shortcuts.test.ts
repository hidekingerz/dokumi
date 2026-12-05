import { JSDOM } from 'jsdom';
import { beforeEach, expect, test } from 'vitest';
import { installShortcuts } from '../src/lib/shortcuts';

// テストごとに、きれいな document を作る
let dom: JSDOM;
let doc: Document;
let items: HTMLButtonElement[];
let dialog: HTMLDialogElement;

beforeEach(() => {
  dom = new JSDOM(`<!doctype html><body>
    <ul><li><button>りんご</button></li><li><button>みかん</button></li></ul>
    <dialog><h2>ショートカット</h2><p>↓ / ↑ 次 / 前の商品</p></dialog>
  </body>`);
  doc = dom.window.document;
  items = [...doc.querySelectorAll('button')];
  dialog = doc.querySelector('dialog')!;
  installShortcuts(doc, doc.querySelector('ul')!, dialog);
});

function press(target: EventTarget, key: string) {
  target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true }));
}

test('↓ と ↑ で商品のあいだをフォーカスが移る', () => {
  items[0].focus();
  press(items[0], 'ArrowDown');
  expect(doc.activeElement).toBe(items[1]);
  press(items[1], 'ArrowUp');
  expect(doc.activeElement).toBe(items[0]);
});

test('? でショートカットの一覧を開く', () => {
  press(doc.body, '?');
  expect(dialog.textContent).toContain('次 / 前の商品');
});

test('一覧が開いている間は矢印キーで背後の一覧を操作しない', () => {
  items[0].focus();
  press(doc.body, '?');
  // 一覧が開くとフォーカスは一覧の外に出るので、矢印キーは body で押す
  press(doc.body, 'ArrowDown');
  expect(doc.activeElement).toBe(items[0]);
});
