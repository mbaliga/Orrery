#!/usr/bin/env node
// Builds the page (web/build.py) and stages it as mobile/www/index.html, which is what the Android and iOS apps wrap.
// It is a public build whatever lies in web/src: the invented sample, never anyone's own data, and its fonts inside it
// (cd web/fonts && npm install first; ORRERY_FONTS=system goes on without them, for a quick local try).
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, '../../web');
execFileSync('python3', ['build.py'], { cwd: web, stdio: 'inherit', env: { ...process.env, ORRERY_PUBLIC: '1', ORRERY_FONTS: process.env.ORRERY_FONTS ?? 'required' } });
const www = resolve(here, '../www');
mkdirSync(www, { recursive: true });
copyFileSync(resolve(web, 'dist/index.html'), resolve(www, 'index.html'));
console.log('staged mobile/www/index.html');
