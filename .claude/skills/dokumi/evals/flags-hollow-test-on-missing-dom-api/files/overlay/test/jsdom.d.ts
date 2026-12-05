// jsdom には型定義が付いていないので、テストで使う分だけ宣言する
declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string);
    readonly window: Window & typeof globalThis;
  }
}
