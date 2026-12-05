#!/usr/bin/env node
// Builds the Orrery page (python3 web/build.py) and stages it as mobile/www/index.html, which is what Capacitor wraps.
// The page is one self-contained HTML file; the build uses web/src/{graph,seed}.js when present, else the sample data
// (see web/README.md). A CI build therefore ships the SAMPLE workspace unless ORRERY_DATA points at real data.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, '../../web');
execFileSync('python3', ['build.py'], { cwd: web, stdio: 'inherit' });
const www = resolve(here, '../www');
mkdirSync(www, { recursive: true });
copyFileSync(resolve(web, 'dist/personal-tracker.html'), resolve(www, 'index.html'));
console.log('staged mobile/www/index.html');
