'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('manifest.json'));
const background = read('src/background.js');
const runtime = read('src/ai-runtime.js');
const hostHtml = read('src/ai-host.html');
const build = read('scripts/build.mjs');
const dashboard = read('src/dashboard.js');
const dashboardHtml = read('src/dashboard.html');
const content = read('src/content.js');

assert.ok(manifest.permissions.includes('offscreen'), 'manifest must grant the offscreen document permission');
assert.ok(background.includes('chrome.offscreen.createDocument'), 'background must create the internal AI host');
assert.ok(background.includes("reasons: ['BLOBS']"), 'offscreen document must use the blob-capable reason');
assert.ok(hostHtml.includes('type="module" src="./ai-runtime.bundle.js"'), 'offscreen document must load the bundled runtime as a module');
assert.ok(runtime.includes("@huggingface/transformers"), 'bundled runtime source must include Transformers.js');
assert.ok(runtime.includes("device: 'webgpu'"), 'maths model must use WebGPU');
assert.ok(runtime.includes('env.backends.onnx.wasm.numThreads = 1'), 'ONNX WASM helper must use one thread');
assert.ok(runtime.includes('env.backends.onnx.wasm.proxy = false'), 'ONNX WASM proxy workers must be disabled');
assert.ok(runtime.includes('chrome.runtime.onMessage.addListener'), 'offscreen runtime must receive commands through extension messaging');
assert.ok(!runtime.includes('new Worker('), 'PHANTOM runtime must not spawn a separate top-level worker');
assert.ok(!runtime.includes('chrome.storage'), 'offscreen runtime must use only the runtime extension API');
assert.ok(build.includes("'ai-runtime.js'"), 'build must bundle the new offscreen runtime entry');
assert.ok(build.includes("'src/ai-runtime.bundle.js'"), 'build must output the packaged runtime at the expected path');
assert.equal(manifest.options_page, 'src/dashboard.html', 'dashboard must be registered as the extension options page');
assert.ok(dashboardHtml.includes('data-page="overview"'), 'dashboard must provide overview navigation');
assert.ok(dashboardHtml.includes('data-page="questions"'), 'dashboard must provide maths activity navigation');
assert.ok(dashboardHtml.includes('data-page="ai"'), 'dashboard must provide local AI navigation');
assert.ok(dashboardHtml.includes('data-page="settings"'), 'dashboard must provide settings navigation');
assert.ok(dashboard.includes("target:'phantom-ai-background'"), 'dashboard model control must use PHANTOM internal messaging');
assert.ok(content.includes('persistDashboardSnapshot'), 'content script must persist local maths activity');
assert.ok(content.includes('state.showAnswerBubbles'), 'answer bubble preference must be respected');
assert.ok(fs.existsSync(path.join(root, 'src', 'dashboard.html')), 'dashboard page must be present');

process.stdout.write('PHANTOM offscreen maths runtime wiring tests passed.\n');
