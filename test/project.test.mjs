import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createSketch, deleteSketch, listSketches, readSketch, renameSketch, slug, writeSketch } from '../lib/project.mjs';

const LINE = { id: 'l1', type: 'line', color: 'ink', width: 'm', x1: 0, y1: 0, x2: 10, y2: 10 };

test('slug', () => {
  assert.equal(slug('Mijn Schets: één!'), 'mijn-schets-een');
  assert.equal(slug('***'), '');
});

test('create, list, write, read, rename and delete sketches; paths stay inside the project', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sketch-'));
  fs.mkdirSync(path.join(root, 'node_modules'));
  fs.writeFileSync(path.join(root, 'node_modules', 'x.sketch.svg'), '');
  const first = await createSketch(root, 'Idee');
  const second = await createSketch(root, 'Idee', [LINE]);
  assert.deepEqual([first, second], [path.join('sketches', 'idee.sketch.svg'), path.join('sketches', 'idee-2.sketch.svg')]);
  assert.deepEqual((await listSketches(root)).map((s) => s.name).sort(), ['idee', 'idee-2']);
  assert.deepEqual(await readSketch(root, second), [LINE]);
  await writeSketch(root, first, [LINE, { ...LINE, id: 'l2' }]);
  assert.equal((await readSketch(root, first)).length, 2);
  const renamed = await renameSketch(root, first, 'Plattegrond');
  assert.equal(renamed, path.join('sketches', 'plattegrond.sketch.svg'));
  await deleteSketch(root, renamed);
  assert.deepEqual((await listSketches(root)).map((s) => s.name), ['idee-2']);
  await assert.rejects(readSketch(root, '../x.sketch.svg'), { key: 'outside' });
  await assert.rejects(readSketch(root, 'package.json'), { key: 'notSketch' });
  await assert.rejects(readSketch(root, 'gone.sketch.svg'), { key: 'gone' });
  fs.writeFileSync(path.join(root, 'bad.sketch.svg'), '<svg/>');
  await assert.rejects(readSketch(root, 'bad.sketch.svg'), { key: 'notSketch' });
});
