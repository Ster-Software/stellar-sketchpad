// main.mjs and mcp.mjs against a fake 'stellar/extension': the handlers of the sidebar and the panel, and the tools.
import './helpers/stellarShim.mjs';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseSketch } from '../shared/sketchFile.js';

const api = globalThis.__stellarTestApi;
const z = new Proxy(function chain() {}, { get: () => z, apply: () => z });
const got = { handlers: null, tools: {}, emitted: [], sent: [], created: [], toasts: [], saveAsked: [] };
let answer = { prompt: 'Plattegrond', confirm: true };
const disposable = () => ({ dispose() {} });
Object.assign(api, {
  sidebar: { handle: (h) => { got.handlers = h; return disposable(); }, emit: (e) => got.emitted.push(`sidebar:${e}`) },
  panels: { handle: () => disposable(), emit: (id, e, data) => got.emitted.push(`panel:${e}:${JSON.stringify(data)}`), open: async () => {} },
  commands: { register: () => disposable() },
  dialogs: { prompt: async () => answer.prompt, confirm: async () => answer.confirm, saveFile: async (o) => { got.saveAsked.push(o); return answer.saveAs === undefined ? o.defaultPath : answer.saveAs; } },
  chats: { list: async () => [{ id: 'c1', title: 'Werk', status: 'idle' }], send: async (id, text) => got.sent.push([id, text]), new: async (o) => got.created.push(o) },
  tools: { register: (name, def) => { got.tools[name] = def; return disposable(); } },
  z,
});
api.notify = Object.assign((m) => got.toasts.push(m), { error: (m) => got.toasts.push(m), success: (m) => got.toasts.push(m) });

let root;
let storage;
const ctx = () => ({ window: 1, project: { root } });
const PNG = `data:image/png;base64,${Buffer.from('png').toString('base64')}`;

before(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'sketch-main-'));
  storage = fs.mkdtempSync(path.join(os.tmpdir(), 'sketch-store-'));
  const main = await import('../main.mjs');
  await main.activate({ subscriptions: [], storagePath: storage });
  await import('../mcp.mjs');
});

test('Nieuwe schets writes nothing; Opslaan asks a name and makes the file; save, load, list', async () => {
  await got.handlers.create({}, ctx());
  assert.deepEqual(await got.handlers.take({}, ctx()), { new: true });
  assert.deepEqual(await got.handlers.list({}, ctx()), []);
  answer = { ...answer, prompt: undefined };
  assert.equal(await got.handlers.saveNew({ elements: [] }, ctx()), null, 'cancelled: no file');
  answer = { ...answer, prompt: 'Schets' };
  const file = await got.handlers.saveNew({ elements: [{ type: 'rect', x1: 0, y1: 0, x2: 10, y2: 10 }, { type: 'nope' }] }, ctx());
  assert.equal(file, path.join('sketches', 'schets.sketch.svg'));
  assert.equal((await got.handlers.load({ file }, ctx())).length, 1);
  const text = await got.handlers.save({ file, elements: [{ type: 'rect', x1: 0, y1: 0, x2: 10, y2: 10 }] }, ctx());
  assert.equal(parseSketch(text).length, 1);
  assert.deepEqual((await got.handlers.list({}, ctx())).map((s) => s.name), ['schets']);
  answer = { ...answer, prompt: 'Plattegrond' };
});

test('rename and remove ask first and tell the panel', async () => {
  const [{ file }] = await got.handlers.list({}, ctx());
  const to = await got.handlers.rename({ file }, ctx());
  assert.equal(to, path.join('sketches', 'plattegrond.sketch.svg'));
  assert.ok(got.emitted.some((e) => e.startsWith('panel:renamed:')));
  answer = { ...answer, confirm: false };
  assert.equal(await got.handlers.remove({ file: to }, ctx()), false);
  answer = { ...answer, confirm: true };
  assert.equal(await got.handlers.remove({ file: to }, ctx()), true);
  assert.deepEqual(await got.handlers.list({}, ctx()), []);
  await assert.rejects(got.handlers.load({ file: to }, ctx()), /error\.gone/);
});

test('send to a chat: the PNG is written outside the project and its path goes in the message', async () => {
  answer = { ...answer, prompt: 'Chat' };
  const file = await got.handlers.saveNew({ elements: [] }, ctx());
  await got.handlers.sendToChat({ file, chat: 'c1', png: PNG }, ctx());
  const [[chat, message]] = got.sent;
  assert.equal(chat, 'c1');
  assert.equal(message, 'chatMessage');
  const previews = fs.readdirSync(path.join(storage, 'previews'));
  assert.equal(previews.length, 1);
  await got.handlers.sendToChat({ file: null, name: 'Naamloos', chat: null, png: PNG }, ctx());
  assert.equal(got.created.length, 1);
  assert.equal(got.created[0].prompt, 'chatMessageUnsaved');
  await assert.rejects(got.handlers.sendToChat({ file, chat: 'c1', png: 'data:text/html,x' }, ctx()), /error\.badImage/);
  assert.deepEqual(await got.handlers.chats(), [{ id: 'c1', title: 'Werk' }]);
});

test('export: asks where (the sketch\'s folder first, then the last one), writes there, or nothing when cancelled', async () => {
  answer = { ...answer, prompt: 'Export' };
  const file = await got.handlers.saveNew({ elements: [] }, ctx());
  const png = await got.handlers.export({ file, format: 'png', data: PNG }, ctx());
  assert.equal(png, path.join(root, file.replace(/\.sketch\.svg$/, '.png')));
  assert.equal(fs.readFileSync(png, 'utf8'), 'png');
  assert.deepEqual(got.saveAsked[0].filters, [{ name: 'PNG', extensions: ['png'] }]);
  const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'sketch-out-'));
  answer = { ...answer, saveAs: path.join(elsewhere, 'plaatje') };
  const svg = await got.handlers.export({ file, format: 'svg', data: '<svg/>' }, ctx());
  assert.equal(svg, path.join(elsewhere, 'plaatje.svg'), 'the extension is added');
  answer = { ...answer, saveAs: undefined };
  await got.handlers.export({ file, format: 'png', data: PNG }, ctx());
  assert.equal(path.dirname(got.saveAsked.at(-1).defaultPath), elsewhere, 'the last folder is suggested');
  answer = { ...answer, saveAs: null };
  assert.equal(await got.handlers.export({ file, format: 'png', data: PNG }, ctx()), null);
  answer = { ...answer, saveAs: undefined };
  await assert.rejects(got.handlers.export({ file, format: 'svg', data: '<html>' }, ctx()), /error\.badImage/);
  assert.equal(got.toasts.at(-1).action.command, 'sketchpad.reveal');
});

test('pictures: pasted into the store by content, saved into the sketch file, back from the file when opened', async () => {
  const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
  const id = await got.handlers.addImage({ data: PIXEL }, ctx());
  assert.match(id, /^[a-f0-9]{40}\.png$/);
  assert.equal(await got.handlers.addImage({ data: PIXEL }, ctx()), id, 'the same picture, the same id');
  await assert.rejects(got.handlers.addImage({ data: 'data:text/html;base64,eA==' }, ctx()), /error\.badImage/);
  assert.deepEqual(await got.handlers.images({ ids: [id, 'nope.png'] }, ctx()), { [id]: PIXEL });

  answer = { ...answer, prompt: 'Met plaatje' };
  const picture = { id: 'p1', type: 'image', image: id, x: 0, y: 0, w: 100, h: 100 };
  const file = await got.handlers.saveNew({ elements: [picture] }, ctx());
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  assert.match(text, /<image x="0" y="0" width="100" height="100" href="data:image\/png;base64,/);

  // Gone from the store (another computer): opening the sketch brings it back from the file.
  fs.rmSync(path.join(storage, 'images', id));
  assert.deepEqual(await got.handlers.images({ ids: [id] }, ctx()), {});
  assert.deepEqual(await got.handlers.load({ file }, ctx()), [picture]);
  assert.deepEqual(await got.handlers.images({ ids: [id] }, ctx()), { [id]: PIXEL });

  // An agent drawing in it keeps the picture in the file.
  await got.tools.draw.run({ file, elements: [{ type: 'line', x1: 0, y1: 0, x2: 50, y2: 50 }] }, ctx());
  assert.match(fs.readFileSync(path.join(root, file), 'utf8'), /<image /);
});

test('MCP: draw in a new sketch, add, remove by id, replace; read and list', async () => {
  const first = await got.tools.draw.run({ name: 'Diagram', elements: [
    { type: 'rect', x1: 0, y1: 0, x2: 160, y2: 60 }, { type: 'text', x: 20, y: 18, text: 'Client' },
  ] }, ctx());
  assert.equal(first.file, path.join('sketches', 'diagram.sketch.svg'));
  assert.equal(first.elements, 2);
  const second = await got.tools.draw.run({ file: first.file, elements: [{ id: first.added[0], type: 'arrow', x1: 160, y1: 30, x2: 260, y2: 30 }] }, ctx());
  assert.equal(second.elements, 3);
  assert.notEqual(second.added[0], first.added[0]);
  const third = await got.tools.draw.run({ file: first.file, remove: [first.added[1]] }, ctx());
  assert.equal(third.elements, 2);
  const read = await got.tools.read.run({ file: first.file }, ctx());
  assert.deepEqual(read.elements.map((el) => el.type), ['rect', 'arrow']);
  await got.tools.draw.run({ file: first.file, replace: true, elements: [{ type: 'ellipse', x1: 0, y1: 0, x2: 50, y2: 50 }] }, ctx());
  assert.equal((await got.tools.read.run({ file: first.file }, ctx())).elements.length, 1);
  assert.ok((await got.tools.list.run({}, ctx())).some((s) => s.name === 'diagram'));
  await assert.rejects(got.tools.read.run({ file: '../x.sketch.svg' }, ctx()), /error\.outside/);
});
