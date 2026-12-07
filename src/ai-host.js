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
    if (['ready', 'starting', 'progress', 'error'].includes(data.type)) {
      const aiState = data.type === 'error' && data.stage === 'solve' ? 'ready' : data.type;
      const update = { phantomAiState: aiState, phantomAiUpdatedAt: Date.now() };
      if (data.type === 'error' && data.stage !== 'solve') update.phantomAiError = String(data.message || 'Local AI error');
      if (data.type === 'ready') update.phantomAiError = '';
      chrome.storage.local.set(update);
    }
    if (data.clientId) connectedClients.add(data.clientId);
    chrome.runtime.sendMessage({
      target: 'phantom-ai-client',
      ...data
    }).catch(() => {
      // The requesting tab may have closed.
    });
  });

  nextWorker.addEventListener('error', (event) => {
    const message = event && event.message
      ? event.message
      : 'The bundled PHANTOM maths worker could not start.';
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
