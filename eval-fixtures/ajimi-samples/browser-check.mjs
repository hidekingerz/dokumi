// ajimi の確認スクリプトの見本。eval-fixtures/ajimi-app をこの items.json で確かめる。script-tests.sh が流す。
// 使い方: WORK=<作業場所> SCOPE=R BASE_URL=http://127.0.0.1:5180 AJIMI=<ajimi のディレクトリ> node browser-check.mjs
const { run } = await import(`${process.env.AJIMI}/scripts/runner.mjs`);
const BASE = process.env.BASE_URL;
const open = async ({ page, act }) => {
  await act(1, '画面を開く', '/', () => page.goto(`${BASE}/`));
  await page.getByRole('list', { name: 'メモの一覧' }).getByRole('listitem').first().waitFor();
};
const notes = (page) => page.getByRole('list', { name: 'メモの一覧' }).getByRole('listitem');

await run({
  baseUrl: BASE,
  conditions: [{ name: 'desktop', width: 1280, height: 800 }],
  handlers: {
    'T-001': async (t) => {
      await open(t);
      t.step(1, (await notes(t.page).count()) > 0, await notes(t.page).allTextContents());
      const count = t.page.getByRole('status');
      await count.filter({ hasText: '件' }).waitFor();
      t.step(2, (await count.textContent()) === '3 件', await count.textContent());
      await t.shot('list');
    },
    'T-002': async (t) => {
      await open(t);
      t.step(1, true, '一覧が表示された');
      await t.page.getByRole('textbox', { name: 'タイトル' }).fill('試験のメモ');
      await t.act(2, '追加を押す', '追加', () => t.page.getByRole('button', { name: '追加' }).click());
      await notes(t.page).filter({ hasText: '試験のメモ' }).waitFor();
      t.step(2, (await notes(t.page).last().textContent()).includes('試験のメモ'), await notes(t.page).allTextContents());
    },
    'T-003': async (t) => {
      await open(t);
      t.step(1, true, '一覧が表示された');
      await t.act(2, '削除を押す', '牛乳を買う を削除', () => t.page.getByRole('button', { name: '牛乳を買う を削除' }).click());
      t.step(2, (await notes(t.page).filter({ hasText: '牛乳を買う' }).count()) === 0, await notes(t.page).allTextContents());
    },
    'T-004': async (t) => {
      await open(t);
      t.step(1, await t.page.getByRole('searchbox', { name: '検索語' }).or(t.page.getByRole('textbox', { name: '検索語' })).isVisible(), '検索の欄');
      await t.page.getByRole('textbox', { name: '検索語' }).fill('会議');
      await t.act(2, '検索を押す', '検索', () => t.page.getByRole('button', { name: '検索' }).click());
      const results = t.page.getByRole('list', { name: '検索結果' }).getByRole('listitem');
      const shown = await results.first().waitFor({ timeout: 2000 }).then(() => true, () => false);
      t.step(2, shown && (await results.allTextContents()).join('|') === '会議の資料を送る', await results.allTextContents());
    },
    'T-005': async (t) => {
      await open(t);
      t.step(1, true, '一覧が表示された');
      await t.act(2, '共有を押す', '会議の資料を送る をメールで共有', () => t.page.getByRole('button', { name: '会議の資料を送る をメールで共有' }).click());
      await t.page.getByRole('status').filter({ hasText: '共有' }).waitFor();
      t.step(2, (await t.page.getByRole('status').textContent()) === 'メールで共有しました', await t.page.getByRole('status').textContent());
    },
  },
});
