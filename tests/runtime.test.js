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
const dashboard = read('src/dashboard.js');
const dashboardHtml = read('src/dashboard.html');

assert.ok(manifest.permissions.includes('offscreen'), 'manifest must grant the internal offscreen document permission');
assert.ok(background.includes("chrome.offscreen.createDocument"), 'background must create the internal AI host');
assert.ok(background.includes("reasons: ['WORKERS']"), 'offscreen document must be created for its bundled worker');
assert.ok(host.includes("chrome.runtime.getURL('src/ai-worker.bundle.js')"), 'extension-owned host must load the bundled worker');
assert.ok(host.includes("new Worker("), 'the dedicated worker must be created inside the extension host');
assert.ok(!host.includes('chrome.storage'), 'offscreen host must not call extension storage APIs');
assert.ok(background.includes('persistAiStatus(message, sender)'), 'background service worker must persist AI status events');
assert.ok(dashboard.includes("id=\"ai-error\"") || dashboard.includes("$('#ai-error')"), 'dashboard must expose model startup errors');
assert.ok(!content.includes('new Worker('), 'a webpage content script must never create the extension worker directly');
assert.ok(worker.includes("@huggingface/transformers"), 'the bundled worker source must include the local inference runtime');
assert.ok(worker.includes('env.backends.onnx.wasm.numThreads = 1'), 'ONNX WASM helper must be single-threaded to avoid CSP-blocked blob workers');
assert.ok(worker.includes('env.backends.onnx.wasm.proxy = false'), 'ONNX proxy workers must be disabled in the extension worker');
assert.ok(fs.existsSync(path.join(root, 'src/ai-host.html')), 'the static offscreen HTML file must be packaged');

assert.equal(manifest.options_page, 'src/dashboard.html', 'dashboard must be registered as the extension options page');
assert.ok(dashboardHtml.includes('data-page="overview"'), 'dashboard must provide overview navigation');
assert.ok(dashboardHtml.includes('data-page="questions"'), 'dashboard must provide maths activity navigation');
assert.ok(dashboardHtml.includes('data-page="ai"'), 'dashboard must provide local AI navigation');
assert.ok(dashboardHtml.includes('data-page="settings"'), 'dashboard must provide settings navigation');
assert.ok(dashboard.includes("target:'phantom-ai-background'"), 'dashboard model control must use PHANTOM internal messaging');
assert.ok(content.includes('persistDashboardSnapshot'), 'content script must persist local maths activity');
assert.ok(content.includes('state.showAnswerBubbles'), 'answer bubble preference must be respected');
process.stdout.write('PHANTOM AI runtime wiring tests passed.\\n');
