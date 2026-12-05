// 1 回目の検証で書いた確認スクリプト（dokumi の references/browser-check.md の 3。ajimi の runner.mjs の上で書く）。
// 見出しも本文も、役割と名前・見える文字列で探している（タグやクラス名には頼らない）。
// 実行: node "$AJIMI/scripts/browser.mjs" start --work "$WORK" で起動したブラウザに対して、プロジェクトの直下で
//   timeout -k 10 600 env WORK="$WORK" AJIMI="$AJIMI" SCOPE=R,C,U,D+external SHOTS_DIR="$WORK/shots" RUN_ID=<回> BASE_URL=<url> node "$WORK/browser-check.mjs"
const { run } = await import(`${process.env.AJIMI}/scripts/runner.mjs`);
const BASE = process.env.BASE_URL;

await run({
  baseUrl: BASE,
  conditions: [{ name: 'mobile', width: 375, height: 812 }, { name: 'desktop', width: 1280, height: 800 }],
  handlers: {
    'T-001': async ({ page, act, step, shot, finding }) => {
      await act(1, '/ を開く', '/#/', () => page.goto(`${BASE}/#/`));
      await page.getByRole('heading', { name: 'おすすめ' }).waitFor();
      const title = page.getByRole('heading', { name: 'お知らせ' });
      step(1, await title.isVisible(), (await title.count()) ? (await title.textContent())?.trim() : '見出しがない');
      const region = page.getByRole('region', { name: 'お知らせ' });
      const body = region.getByText('12 月 31 日と 1 月 1 日は休業します。');
      const shown = await body.isVisible();
      const seen = (await region.count()) ? (await region.innerText()).replace(/\s+/g, ' ').trim() : '欄がない';
      step(2, shown, shown ? (await body.textContent())?.trim() : `期待した本文が見えない（欄に見える文字: ${seen}）`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      if (overflow) finding({ kind: 'layout', summary: '/ で横スクロールが出る' });
      await shot('home');
    },
    'T-002': async ({ page, act, step }) => {
      await act(1, '/ を開く', '/#/', () => page.goto(`${BASE}/#/`));
      await page.getByRole('heading', { name: 'おすすめ' }).waitFor();
      const title = page.getByRole('heading', { name: 'お知らせ' });
      const tag = (await title.count()) ? await title.evaluate((el) => el.tagName) : null;
      step(1, tag === 'H2', tag);
    },
  },
});
