// ajimi の確認スクリプトの見本（ブラウザ拡張機能）。eval-fixtures/extension-app をビルドした dist/ を、
// browser.mjs start --extension <dist> で読み込んだブラウザで、extension-items.json の項目を確かめる。script-tests.sh が流す。
// 使い方: WORK=<作業場所> SCOPE=R AJIMI=<ajimi のディレクトリ> node extension-browser-check.mjs
// baseUrl は渡さない。runner.mjs が items.json の target.baseUrl（chrome-extension://{extension}/newtab.html）の {extension} を、
// browser.json に書いた拡張機能の ID に置き換える。
const { run } = await import(`${process.env.AJIMI}/scripts/runner.mjs`);
const links = (page) => page.getByRole('region', { name: 'リンク' }).getByRole('listitem');

await run({
  conditions: [{ name: 'desktop', width: 1280, height: 800 }],
  handlers: {
    'T-001': async (t) => {
      await t.act(1, '拡張機能のページを開く', t.baseUrl, () => t.page.goto(t.baseUrl));
      const heading = t.page.getByRole('heading', { level: 1 });
      t.step(1, (await heading.textContent()) === 'リンク', await heading.textContent());
      await links(t.page).first().waitFor();
      const titles = await links(t.page).allTextContents();
      t.step(2, titles.join(',') === 'カレンダー,ドキュメント,メール', titles);
      await t.shot('links');
    },
    'T-002': async (t) => {
      await t.act(1, '新しいタブを開く', 'chrome://newtab/', () => t.page.goto('chrome://newtab/'));
      await t.page.waitForURL(/^chrome-extension:\/\//);
      const id = t.extensions[0].id;
      const url = new URL(t.page.url());
      t.step(1, url.host === id && url.pathname === '/newtab.html' && (await t.page.title()) === '新しいタブ', `${url.protocol}//${url.host}${url.pathname} ${await t.page.title()}`);
    },
  },
});
