'use strict';

const DEFAULT_SETTINGS = {
  enabled: true,
  autoAnswers: true,
  showAnswerBubbles: true,
  orbPosition: null
};

const AI_HOST_DOCUMENT = 'src/ai-host.html';
let creatingAiHost = null;

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS), (stored) => {
    const missing = {};
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      if (typeof stored[key] === 'undefined') missing[key] = value;
    }
    if (Object.keys(missing).length) chrome.storage.local.set(missing);
  });
});

function persistAiStatus(message, sender) {
  if (!message || message.target !== 'phantom-ai-client') return false;
  if (sender && sender.url && !sender.url.startsWith(chrome.runtime.getURL('src/ai-host.html'))) {
    return false;
  }
  if (!['starting', 'progress', 'ready', 'error'].includes(message.type)) return false;

  const isSolveError = message.type === 'error' && message.stage === 'solve';
  const state = isSolveError ? 'ready' : message.type;
  const updates = {
    phantomAiState: state,
    phantomAiUpdatedAt: Date.now()
  };

  if (message.type === 'starting') updates.phantomAiError = '';
  if (message.type === 'ready') {
    updates.mathModelInstalled = true;
    updates.phantomAiError = '';
  }
  if (message.type === 'error') {
    updates.phantomAiError = String(message.message || 'The local maths model encountered an error.').slice(0, 1200);
  }

  chrome.storage.local.set(updates);
  return true;
}

async function ensureAiHostDocument() {
  if (!chrome.offscreen || !chrome.offscreen.createDocument) {
    throw new Error('This Edge version does not support PHANTOM’s internal AI host. Update Edge and reload PHANTOM.');
  }

  const documentUrl = chrome.runtime.getURL(AI_HOST_DOCUMENT);
  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [documentUrl]
    });
    if (contexts.length) return;
  } else if (chrome.offscreen.hasDocument && await chrome.offscreen.hasDocument()) {
    return;
  }

  if (!creatingAiHost) {
    creatingAiHost = chrome.offscreen.createDocument({
      url: AI_HOST_DOCUMENT,
      reasons: ['BLOBS'],
      justification: 'Run PHANTOM’s bundled local maths model directly in its hidden extension document with WebGPU, without a separate worker or webpage origin.'
    }).finally(() => {
      creatingAiHost = null;
    });
  }

  await creatingAiHost;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (persistAiStatus(message, sender)) return false;
  if (!message || message.target !== 'phantom-ai-background') return false;

  (async () => {
    await ensureAiHostDocument();
    chrome.runtime.sendMessage({
      ...message,
      target: 'phantom-ai-host'
    }, (response) => {
      const runtimeError = chrome.runtime.lastError;
      if (runtimeError) {
        sendResponse({ ok: false, error: runtimeError.message });
        return;
      }
      sendResponse(response || { ok: true });
    });
  })().catch((error) => {
    const detail = error && error.message ? error.message : String(error);
    chrome.storage.local.set({
      phantomAiState: 'error',
      phantomAiError: detail.slice(0, 1200),
      phantomAiUpdatedAt: Date.now()
    });
    sendResponse({ ok: false, error: detail });
  });

  return true;
});
