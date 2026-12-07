import { LINKS, sortLinks } from './links.js';
import { addMemo, canAdd } from './memo.js';

const list = document.getElementById('links');
for (const link of sortLinks(LINKS)) {
  const item = document.createElement('li');
  const anchor = document.createElement('a');
  anchor.href = link.url;
  anchor.textContent = link.title;
  item.append(anchor);
  list.append(item);
}

const form = document.getElementById('memo-form');
const input = document.getElementById('memo-input');
const button = document.getElementById('memo-add');
const memoList = document.getElementById('memos');
let memos = [];

function render() {
  memoList.replaceChildren(
    ...memos.map((memo) => {
      const item = document.createElement('li');
      item.textContent = memo;
      return item;
    }),
  );
}

input.addEventListener('input', () => {
  button.disabled = !canAdd(input.value);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!canAdd(input.value)) return;
  memos = addMemo(memos, input.value);
  await chrome.storage.local.set({ memos });
  input.value = '';
  button.disabled = true;
  render();
});

const saved = await chrome.storage.local.get('memos');
memos = Array.isArray(saved.memos) ? saved.memos : [];
render();
