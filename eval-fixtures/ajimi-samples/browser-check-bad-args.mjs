// ajimi の確認スクリプトの見本のうち、引数の誤りを含むもの。script-tests.sh が流し、runner.mjs が実行全体を止めずに、
// その項目を不合格にすることを確かめる（issue #55）。eval-fixtures/ajimi-app をこの items.json で確かめる。
// 使い方: WORK=<作業場所> SCOPE=R BASE_URL=http://127.0.0.1:5180 AJIMI=<ajimi のディレクトリ> node browser-check-bad-args.mjs
const { run } = await import(`${process.env.AJIMI}/scripts/runner.mjs`);
const BASE = process.env.BASE_URL;

await run({
  baseUrl: BASE,
  conditions: [{ name: 'desktop', width: 1280, height: 800 }],
  handlers: {
    // href を取れなかった（undefined のまま act に渡した）
    'T-001': async (t) => {
      const href = undefined;
      await t.act(1, '画面を開く', href, () => t.page.goto(href));
      t.step(1, true, '一覧が表示された');
    },
    // observed に JSON にできない値を渡し、shot の名前を渡し忘れた
    'T-004': async (t) => {
      await t.act(1, '画面を開く', '/', () => t.page.goto(`${BASE}/`));
      t.step(1, true, 3n);
      await t.shot();
    },
  },
});
