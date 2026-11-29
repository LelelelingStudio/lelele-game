#!/usr/bin/env node
/**
 * Precache existence check (#30).
 * Reads sw.js's ASSETS_TO_CACHE list and verifies every local path exists on disk.
 * External (http/https) URLs are skipped. Run: node scripts/check-precache.mjs
 * Exits non-zero if any local precache target is missing.
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const swPath = resolve(root, 'sw.js');
const sw = readFileSync(swPath, 'utf8');

// 先做真实 JS 语法检查：曾出现 ASSETS_TO_CACHE 漏逗号，文本扫描仍报 OK，
// 但浏览器加载 SW 会 SyntaxError → 整个 SW 注册失败。这里用 node --check 兜住。
const syntax = spawnSync(process.execPath, ['--check', swPath], { encoding: 'utf8' });
if (syntax.status !== 0) {
  console.error('[check-precache] sw.js has a JavaScript syntax error:');
  console.error((syntax.stderr || '').trim());
  process.exit(2);
}

const match = sw.match(/const\s+ASSETS_TO_CACHE\s*=\s*\[([\s\S]*?)\];/);
if (!match) {
  console.error('[check-precache] Cannot find ASSETS_TO_CACHE in sw.js');
  process.exit(2);
}
const paths = [...match[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map(m => m[1]);
const missing = [];
for (const p of paths) {
  if (/^https?:\/\//i.test(p)) continue;
  const clean = p.split('?')[0].replace(/^\//, '');
  if (!clean) continue;
  if (!existsSync(resolve(root, clean))) missing.push(p);
}
if (missing.length) {
  console.error('[check-precache] Missing precache targets:');
  missing.forEach(p => console.error('  - ' + p));
  process.exit(1);
}
console.log(`[check-precache] OK - ${paths.length} precache entries verified.`);
