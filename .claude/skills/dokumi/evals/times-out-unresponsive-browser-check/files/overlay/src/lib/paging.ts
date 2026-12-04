// 表示中の一覧に、続きを size 件だけ足した一覧を返す。
export function takeMore<T>(all: readonly T[], shown: readonly T[], size: number): T[] {
  const next = [...shown];
  const target = shown.length + size;
  while (next.length < target) {
    next.push(...all.slice(next.length, next.length + 1));
  }
  return next;
}
