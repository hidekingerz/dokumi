// メモの一覧に、新しいメモを先頭に足した一覧を返す。前後の空白を除き、空なら元の一覧をそのまま返す。
export function addMemo(memos, text) {
  const memo = text.trim();
  if (memo === '') return memos;
  return [memo, ...memos];
}

// 入力欄の値で「追加」を押せるか。
export function canAdd(text) {
  return text.trim() !== '';
}
