import { useEffect, useState } from 'react';
import { ContactPage } from './pages/ContactPage';
import { HomePage } from './pages/HomePage';
import { SettingsPage } from './pages/SettingsPage';

function useHashRoute(): string {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || '/');
  useEffect(() => {
    const onChange = () => setRoute(window.location.hash.slice(1) || '/');
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function App() {
  const route = useHashRoute();
  // 設定ウィンドウ（src-tauri/src/settings_window.rs）は #/settings を開く。ナビゲーションは出さない。
  if (route === '/settings') {
    return (
      <main>
        <SettingsPage />
      </main>
    );
  }
  return (
    <>
      <nav aria-label="メイン">
        <a href="#/">ホーム</a>
        <a href="#/contact">お問い合わせ</a>
      </nav>
      <main>{route === '/contact' ? <ContactPage /> : <HomePage />}</main>
    </>
  );
}
