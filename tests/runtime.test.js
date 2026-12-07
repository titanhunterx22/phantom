'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('manifest.json'));
const content = read('src/content.js');
const background = read('src/background.js');
const host = read('src/ai-host.js');
const worker = read('src/ai-worker.js');

assert.ok(manifest.permissions.includes('offscreen'), 'manifest must grant the internal offscreen document permission');
assert.ok(background.includes("chrome.offscreen.createDocument"), 'background must create the internal AI host');
assert.ok(background.includes("reasons: ['WORKERS']"), 'offscreen document must be created for its bundled worker');
assert.ok(host.includes("chrome.runtime.getURL('src/ai-worker.bundle.js')"), 'extension-owned host must load the bundled worker');
assert.ok(host.includes("new Worker("), 'the dedicated worker must be created inside the extension host');
assert.ok(!content.includes('new Worker('), 'a webpage content script must never create the extension worker directly');
assert.ok(worker.includes("@huggingface/transformers"), 'the bundled worker source must include the local inference runtime');
assert.ok(fs.existsSync(path.join(root, 'src/ai-host.html')), 'the static offscreen HTML file must be packaged');

process.stdout.write('PHANTOM AI runtime wiring tests passed.\\n');
