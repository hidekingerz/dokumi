// 新しいタブに並べるリンク。
export const LINKS = [
  { title: 'カレンダー', url: 'https://calendar.example.com/' },
  { title: 'メール', url: 'https://mail.example.com/' },
  { title: 'ドキュメント', url: 'https://docs.example.com/' },
];

// リンクの一覧を、表示する順（題名の五十音順）に並べ替えて返す。元の配列は変えない。
export function sortLinks(links) {
  return [...links].sort((a, b) => a.title.localeCompare(b.title, 'ja'));
}
