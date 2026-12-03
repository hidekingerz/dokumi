import { useState, type FormEvent } from 'react';
import { Button } from '../components/Button';

export type Settings = {
  notifyNews: boolean;
  notifySale: boolean;
  notifyShipping: boolean;
  theme: 'light' | 'dark' | 'system';
  fontSize: 'small' | 'medium' | 'large';
};

const INITIAL: Settings = { notifyNews: true, notifySale: false, notifyShipping: true, theme: 'system', fontSize: 'medium' };

export function SettingsPage({ onSave = () => {} }: { onSave?: (settings: Settings) => void }) {
  const [settings, setSettings] = useState<Settings>(INITIAL);
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((s) => ({ ...s, [key]: value }));
    setSaved(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(settings);
    setSaved(true);
  };
  return (
    <form onSubmit={submit}>
      <h1>設定</h1>
      <fieldset>
        <legend>通知</legend>
        <label className="check">
          <input type="checkbox" checked={settings.notifyNews} onChange={(e) => set('notifyNews', e.target.checked)} />
          新着のお知らせ
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.notifySale} onChange={(e) => set('notifySale', e.target.checked)} />
          セールのお知らせ
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.notifyShipping} onChange={(e) => set('notifyShipping', e.target.checked)} />
          発送のお知らせ
        </label>
      </fieldset>
      <fieldset>
        <legend>表示</legend>
        <div className="field">
          <label htmlFor="theme">テーマ</label>
          <select id="theme" value={settings.theme} onChange={(e) => set('theme', e.target.value as Settings['theme'])}>
            <option value="light">ライト</option>
            <option value="dark">ダーク</option>
            <option value="system">システムに合わせる</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="font-size">文字の大きさ</label>
          <select id="font-size" value={settings.fontSize} onChange={(e) => set('fontSize', e.target.value as Settings['fontSize'])}>
            <option value="small">小</option>
            <option value="medium">中</option>
            <option value="large">大</option>
          </select>
        </div>
      </fieldset>
      <div className="row">
        <Button type="submit" variant="primary">保存</Button>
        {saved && <p role="status">保存しました</p>}
      </div>
    </form>
  );
}
