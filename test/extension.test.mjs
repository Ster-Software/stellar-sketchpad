import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import i18n from '../i18n.js';
import { TOOLS } from '../shared/tools.js';

const DIR = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(DIR, file), 'utf8');

test('the Sketchpad extension: its manifest, files and texts in both languages', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(`${manifest.publisher}.${manifest.name}`, 'ster-software.sketchpad');
  assert.doesNotMatch(manifest.description, /%/);
  for (const file of ['main.mjs', 'mcp.mjs', 'icon.jsx', 'icon.png', 'sidebar/index.jsx', 'panels/sketch/index.jsx']) {
    assert.ok(fs.existsSync(path.join(DIR, file)), file);
  }
  const used = new Set();
  const sources = ['lib/service.mjs', 'sidebar/index.jsx', ...fs.readdirSync(path.join(DIR, 'panels/sketch')).map((f) => `panels/sketch/${f}`)];
  for (const file of sources) for (const m of read(file).matchAll(/\bt\('([\w.]+)'/g)) used.add(m[1]);
  for (const m of read('lib/project.mjs').matchAll(/SketchError\('(\w+)'/g)) used.add(`error.${m[1]}`);
  for (const m of read('lib/service.mjs').matchAll(/SketchError\('(\w+)'/g)) used.add(`error.${m[1]}`);
  for (const tool of TOOLS) used.add(`tools.${tool.id}`);
  for (const key of ['ink', 'red', 'orange', 'green', 'blue', 'purple']) used.add(`colors.${key}`);
  for (const key of ['s', 'm', 'l']) used.add(`widths.${key}`);
  for (const ref of JSON.stringify(manifest).matchAll(/%([\w.]+)%/g)) used.add(ref[1]);
  for (const m of read('lib/service.mjs').matchAll(/i18n\.t\('([\w.]+)'/g)) used.add(m[1]);
  const has = (lang, key) => key.split('.').reduce((node, part) => node?.[part], i18n[lang]) !== undefined;
  for (const key of used) for (const lang of ['nl', 'en']) assert.ok(has(lang, key), `${lang}.${key} ontbreekt in i18n.js`);
  const keys = (node, at = '') => Object.entries(node).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${at}${k}.`) : [`${at}${k}`])).sort();
  assert.deepEqual(keys(i18n.en), keys(i18n.nl));
});
