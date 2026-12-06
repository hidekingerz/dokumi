import { LINKS, sortLinks } from './links.js';

const list = document.getElementById('links');
for (const link of sortLinks(LINKS)) {
  const item = document.createElement('li');
  const anchor = document.createElement('a');
  anchor.href = link.url;
  anchor.textContent = link.title;
  item.append(anchor);
  list.append(item);
}
