import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const {recentLocationKind, decodeRecentPayload} = require('../../../photo/apps/mobile/recent-handoff.cjs');
const read = path => fs.readFile(new URL('../../../'+path, import.meta.url), 'utf8');

test('a gallery label is not an address that can reload the picture', () => {
  assert.equal(recentLocationKind('相册 · Pictures/浮生图梦/a.jpg'), 'label');
  assert.equal(recentLocationKind('下载 · Download/浮生图梦/a.json'), 'label');
  assert.equal(recentLocationKind(''), 'empty');
  assert.equal(recentLocationKind('  content://media/external/images/media/12'), 'readable');
  assert.equal(recentLocationKind('file:///storage/emulated/0/a.jpg'), 'readable');
  assert.equal(recentLocationKind('/storage/emulated/0/a.jpg'), 'readable');
});

test('recent payload bytes round-trip and a label payload is rejected', () => {
  const raw = JSON.stringify({name:'岸.jpg', b64:Buffer.from([0xff, 0xd8, 0xff, 0x00]).toString('base64')});
  const opened = decodeRecentPayload(raw);
  assert.equal(opened.name, '岸.jpg');
  assert.deepEqual(Array.from(opened.bytes), [0xff, 0xd8, 0xff, 0x00]);
  assert.equal(decodeRecentPayload(''), null);
  assert.equal(decodeRecentPayload('相册 · a.jpg'), null);
  assert.equal(decodeRecentPayload('{"name":"a.jpg"}'), null);
});

test('reopening a recent photo hands the bytes to the page instead of only toasting the path', async () => {
  const photo = await read('studio/src/main/java/cn/wuziping/studio/PhotoActivity.java');
  const shell = await read('photo/apps/mobile/mobile-shell.js');
  const page = await read('photo/apps/desktop/src/renderer/app.ts');
  const html = await read('photo/apps/mobile/index.html');
  assert.match(photo, /putExtra\("moduleUri",lastContentUri\)/);
  assert.match(photo, /String takeRecent\(\)/);
  assert.match(photo, /readableLocation\(loc\)/);
  assert.doesNotMatch(photo, /打开最近材料/);
  assert.match(shell, /takeRecent:\s*function/);
  assert.match(shell, /PhotoBridge\.takeRecent/);
  assert.match(shell, /PhotoRecent\.decodeRecentPayload/);
  assert.match(page, /bridge\.takeRecent/);
  assert.match(page, /openPendingRecent/);
  assert.match(html, /recent-handoff\.cjs/);
  const handoff = html.indexOf('recent-handoff.cjs');
  const shellTag = html.indexOf('mobile-shell.js');
  assert.ok(handoff > 0 && handoff < shellTag);
});
