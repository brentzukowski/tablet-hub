// Checks that hold the release together: the offline list names real files, and the version is the same everywhere.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('every file in the offline list exists', () => {
  const list = read('sw.js').match(/const SHELL = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map((s) => s.slice(1, -1));
  assert.ok(list.length >= 10);
  for (const f of list) if (f !== './') assert.ok(fs.existsSync(path.join(root, f)), f + ' is in sw.js but not in the repo');
});

test('the offline cache is named after the app version', () => {
  const version = read('app.js').match(/const VERSION = '([^']+)'/)[1];
  assert.ok(read('sw.js').includes(`const CACHE = 'hub-v${version}';`));
});

test('version.json names the same version as app.js (the hub reloads itself when they differ)', () => {
  const version = read('app.js').match(/const VERSION = '([^']+)'/)[1];
  assert.strictEqual(JSON.parse(read('version.json')).version, version);
});

test('the page only loads its own scripts, styles and fonts', () => {
  const html = read('index.html');
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (m[1] === '#') continue;
    assert.ok(!/^https?:/.test(m[1]), 'outside file: ' + m[1]);
    assert.ok(fs.existsSync(path.join(root, m[1])), m[1] + ' is linked but missing');
  }
});
