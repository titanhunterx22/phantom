'use strict';

let worker = null;
const connectedClients = new Set();

function notify(clientId, type, extra = {}) {
  if (!clientId) return;
  chrome.runtime.sendMessage({
    target: 'phantom-ai-client',
    clientId,
    type,
    ...extra
  }).catch(() => {
    // A page may have closed while a model event was being delivered.
  });
}

function notifyAll(type, extra = {}) {
  for (const clientId of connectedClients) notify(clientId, type, extra);
}

function ensureWorker() {
  if (worker) return worker;

  const workerUrl = chrome.runtime.getURL('src/ai-worker.bundle.js');
  const nextWorker = new Worker(workerUrl, {
    type: 'module',
    name: 'phantom-qwen-maths'
  });

  nextWorker.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.clientId) connectedClients.add(data.clientId);

    // Offscreen documents only have the runtime extension API. Send status
    // through runtime messaging; the service worker owns persistent storage.
    chrome.runtime.sendMessage({
      target: 'phantom-ai-client',
      ...data
    }).catch(() => {
      // The requesting tab may have closed.
    });
  });

  nextWorker.addEventListener('error', (event) => {
    const parts = [];
    if (event && event.message) parts.push(event.message);
    if (event && event.filename) parts.push(event.filename + ':' + (event.lineno || 0) + ':' + (event.colno || 0));
    if (event && event.error) {
      const detail = event.error.stack || event.error.message || String(event.error);
      if (detail && !parts.includes(detail)) parts.push(detail);
    }
    const message = parts.length
      ? parts.join(' · ')
      : 'The bundled PHANTOM maths worker failed during startup. Edge did not expose a detailed worker error. Check the extension worker policy and local runtime bundle.';
    notifyAll('error', { stage: 'worker', message });
    nextWorker.terminate();
    if (worker === nextWorker) worker = null;
  });

  nextWorker.addEventListener('messageerror', () => {
    notifyAll('error', {
      stage: 'worker',
      message: 'PHANTOM could not read a message from its local maths worker. Reload the extension and try again.'
    });
    nextWorker.terminate();
    if (worker === nextWorker) worker = null;
  });

  worker = nextWorker;
  return worker;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target !== 'phantom-ai-host') return false;

  const clientId = message.clientId || null;
  if (clientId) connectedClients.add(clientId);

  try {
    const aiWorker = ensureWorker();
    aiWorker.postMessage({
      type: message.type,
      clientId,
      requestId: message.requestId,
      question: message.question
    });
    sendResponse({ ok: true });
  } catch (error) {
    sendResponse({
      ok: false,
      error: error && error.message
        ? 'The bundled PHANTOM AI worker could not start: ' + error.message
        : String(error)
    });
  }

  return true;
});
