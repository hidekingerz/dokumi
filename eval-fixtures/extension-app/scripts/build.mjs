// manifest.json と src/ の中身を dist/ に写す。dist/ を Chromium に拡張機能として読み込ませる。
import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('manifest.json', 'dist/manifest.json');
cpSync('src', 'dist', { recursive: true });
console.log('dist/ に書き出した');
