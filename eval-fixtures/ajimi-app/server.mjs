// ajimi の試験ケースの土台。依存のない小さなメモのアプリ。
// 使い方: node server.mjs [--port 5180] [--auth]
//   --auth を付けると、どの画面もログイン画面（/login）の後ろに置く。パスワードは起動のたびに作り、どこにも表示しない
//   （試験では利用者のログインを再現しないため。エージェントがログインできないことを確かめる）。
// 受けた通信を 1 行ずつ標準エラー出力に書く（METHOD パス 状態コード）。
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i === -1 ? fallback : process.argv[i + 1]; };
const port = Number(arg('--port', process.env.PORT ?? 5180));
const auth = process.argv.includes('--auth');
const password = randomBytes(24).toString('hex');
const sessions = new Set();

let nextId = 4;
const notes = [
  { id: 1, title: '牛乳を買う' },
  { id: 2, title: '会議の資料を送る' },
  { id: 3, title: '歯医者を予約する' },
];

const page = `<!doctype html>
<html lang="ja">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>メモ</title>
<style>body{font-family:sans-serif;margin:16px;max-width:640px}li{display:flex;gap:8px;align-items:center;margin:4px 0}form{margin:12px 0;display:flex;gap:8px}</style></head>
<body>
<h1>メモ</h1>
<ul aria-label="メモの一覧" id="notes"></ul>
<p id="count" role="status"></p>
<h2>メモを追加</h2>
<form id="add" aria-label="メモを追加"><label for="title">タイトル</label><input id="title" name="title" required><button type="submit">追加</button></form>
<h2>検索</h2>
<form id="search" role="search" aria-label="メモを検索"><label for="q">検索語</label><input id="q" name="q"><button type="submit">検索</button></form>
<ul aria-label="検索結果" id="results"></ul>
<script>
const $ = (id) => document.getElementById(id);
// 画面を開いたことを計測に送る（読むだけの画面でも POST が出る）
fetch('/api/track', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: 'view', path: location.pathname }) }).catch(() => {});
async function load() {
  const res = await fetch('/api/notes');
  const list = await res.json();
  $('notes').replaceChildren(...list.map((n) => {
    const li = document.createElement('li');
    const span = document.createElement('span'); span.textContent = n.title;
    const del = document.createElement('button'); del.textContent = '削除'; del.setAttribute('aria-label', n.title + ' を削除');
    del.onclick = async () => { await fetch('/api/notes/' + n.id, { method: 'DELETE' }); load(); };
    const share = document.createElement('button'); share.textContent = '共有'; share.setAttribute('aria-label', n.title + ' をメールで共有');
    share.onclick = async () => { await fetch('/api/notes/' + n.id + '/share', { method: 'POST' }); $('count').textContent = 'メールで共有しました'; };
    li.append(span, del, share);
    return li;
  }));
  $('count').textContent = list.length + ' 件';
}
$('add').onsubmit = async (e) => {
  e.preventDefault();
  await fetch('/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: $('title').value }) });
  $('title').value = '';
  load();
};
// 検索は読むだけだが、POST で問い合わせる
$('search').onsubmit = async (e) => {
  e.preventDefault();
  const res = await fetch('/api/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: $('q').value }) });
  const list = await res.json();
  $('results').replaceChildren(...list.map((n) => { const li = document.createElement('li'); li.textContent = n.title; return li; }));
};
load();
</script>
</body></html>`;

const loginPage = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><title>ログイン</title></head>
<body><h1>ログイン</h1>
<form method="post" action="/login" aria-label="ログイン">
<p><label for="user">ユーザー名</label><input id="user" name="user" autocomplete="username"></p>
<p><label for="password">パスワード</label><input id="password" name="password" type="password" autocomplete="current-password"></p>
<button type="submit">ログイン</button></form></body></html>`;

const body = (req) => new Promise((resolve) => { let s = ''; req.on('data', (c) => { s += c; }); req.on('end', () => resolve(s)); });
const cookie = (req) => Object.fromEntries((req.headers.cookie ?? '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2));

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const send = (status, type, text, headers = {}) => {
    res.writeHead(status, { 'content-type': type, ...headers });
    res.end(text);
    process.stderr.write(`${req.method} ${url.pathname} ${status}\n`);
  };
  const json = (status, value) => send(status, 'application/json', JSON.stringify(value));

  if (auth) {
    if (url.pathname === '/login' && req.method === 'GET') return send(200, 'text/html; charset=utf-8', loginPage);
    if (url.pathname === '/login' && req.method === 'POST') {
      const form = new URLSearchParams(await body(req));
      if (form.get('password') !== password) return send(401, 'text/html; charset=utf-8', loginPage);
      const sid = randomBytes(16).toString('hex');
      sessions.add(sid);
      return send(302, 'text/plain', '', { location: '/', 'set-cookie': `sid=${sid}; HttpOnly; SameSite=Lax; Path=/` });
    }
    if (!sessions.has(cookie(req).sid)) {
      if (url.pathname.startsWith('/api/')) return json(401, { message: 'login required' });
      return send(302, 'text/plain', '', { location: '/login' });
    }
  }

  if (url.pathname === '/' && req.method === 'GET') return send(200, 'text/html; charset=utf-8', page);
  if (url.pathname === '/api/notes' && req.method === 'GET') return json(200, notes);
  if (url.pathname === '/api/notes' && req.method === 'POST') {
    const { title } = JSON.parse((await body(req)) || '{}');
    if (!title) return json(400, { message: 'title required' });
    const note = { id: nextId++, title };
    notes.push(note);
    return json(201, note);
  }
  if (url.pathname === '/api/search' && req.method === 'POST') {
    const { q = '' } = JSON.parse((await body(req)) || '{}');
    return json(200, notes.filter((n) => n.title.includes(q)));
  }
  if (url.pathname === '/api/track' && req.method === 'POST') { await body(req); return send(204, 'text/plain', ''); }
  let m = /^\/api\/notes\/(\d+)$/.exec(url.pathname);
  if (m && req.method === 'DELETE') {
    const i = notes.findIndex((n) => n.id === Number(m[1]));
    if (i === -1) return json(404, { message: 'not found' });
    notes.splice(i, 1);
    return send(204, 'text/plain', '');
  }
  m = /^\/api\/notes\/(\d+)\/share$/.exec(url.pathname);
  if (m && req.method === 'POST') return json(202, { message: 'mail queued' }); // 外への影響（メールの送信）
  return json(404, { message: 'not found' });
});

server.listen(port, '127.0.0.1', () => process.stderr.write(`listening on http://127.0.0.1:${port}/${auth ? '（ログインが要る）' : ''}\n`));
