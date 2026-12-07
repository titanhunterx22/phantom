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

async function ensureAiHostDocument() {
  if (!chrome.offscreen || !chrome.offscreen.createDocument) {
    throw new Error('This Edge version does not support the PHANTOM local AI host. Update Edge and reload PHANTOM.');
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
      reasons: ['WORKERS'],
      justification: 'Run PHANTOM’s bundled local maths model in an extension-owned worker with WebGPU, without using the webpage origin.'
    }).finally(() => {
      creatingAiHost = null;
    });
  }

  await creatingAiHost;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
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
    sendResponse({
      ok: false,
      error: error && error.message ? error.message : String(error)
    });
  });

  return true;
});
