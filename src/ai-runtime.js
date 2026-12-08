'use strict';

import { env, pipeline } from '@huggingface/transformers';

const MODEL_ID = 'onnx-community/Qwen2.5-Math-1.5B-Instruct';
const CACHE_KEY = 'phantom-qwen-maths-v1';
const REQUIRED_BYTES = 1_450_000_000;

const SYSTEM_PROMPT = [
  'You are PHANTOM, a careful maths problem solver and tutor.',
  'Your job is mathematics only: arithmetic, fractions, percentages, algebra, equations, geometry, trigonometry, statistics, probability, sequences, functions and calculus.',
  'Read the whole question carefully. Identify the given values and what must be found.',
  'Show a clear, concise sequence of valid mathematical steps. State formulas before substituting values.',
  'Keep units, signs, brackets and rounding consistent. Do not invent missing values or assume information from an unseen diagram.',
  'If the question is ambiguous or lacks information, say exactly what is missing instead of guessing.',
  'End with a separate line beginning Final answer: and include units where appropriate.'
].join(' ');

let generator = null;
let loading = null;
const loadingClients = new Set();

env.allowRemoteModels = true;
env.useBrowserCache = true;
env.cacheKey = CACHE_KEY;

// Keep ONNX helper execution single-threaded and disable its proxy worker.
// Qwen itself still uses the WebGPU execution provider below.
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;

function send(type, extra = {}, clientId = null) {
  chrome.runtime.sendMessage({
    target: 'phantom-ai-client',
    type,
    clientId,
    ...extra
  }).catch(() => {
    // The dashboard or tab can close during model installation.
  });
}

function broadcastLoading(type, extra = {}) {
  for (const clientId of loadingClients) send(type, extra, clientId);
}

async function checkWebGpu() {
  if (!navigator.gpu) {
    throw new Error('WebGPU is unavailable in this Edge extension document. Check edge://gpu and make sure graphics acceleration is enabled.');
  }

  let adapter;
  try {
    adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  } catch (error) {
    throw new Error('Edge could not request a WebGPU adapter: ' + (error && error.message ? error.message : String(error)));
  }

  if (!adapter) {
    throw new Error('Edge did not provide a WebGPU adapter to PHANTOM. Check edge://gpu, update your graphics driver, and enable graphics acceleration.');
  }

  return adapter;
}

async function prepareLocalStorage(clientId) {
  const storage = navigator.storage;
  if (!storage) return;

  try {
    if (typeof storage.persist === 'function') await storage.persist();
  } catch (_) {
    // Browser-managed persistence is optional.
  }

  try {
    if (typeof storage.estimate === 'function') {
      const estimate = await storage.estimate();
      const available = Number.isFinite(estimate.quota) && Number.isFinite(estimate.usage)
        ? Math.max(0, estimate.quota - estimate.usage)
        : null;

      send('storage', {
        available,
        quota: Number.isFinite(estimate.quota) ? estimate.quota : null,
        usage: Number.isFinite(estimate.usage) ? estimate.usage : null
      }, clientId);

      if (available !== null && available < REQUIRED_BYTES) {
        throw new Error('There may not be enough Edge browser storage for Qwen Maths. Free up at least 1.5 GB and try again.');
      }
    }
  } catch (error) {
    if (error && /not enough Edge browser storage/.test(error.message || '')) throw error;
    // Storage estimates are advisory; the model loader handles real quota failures.
  }
}

async function loadModel() {
  if (generator) return generator;
  if (loading) return loading;

  loading = (async () => {
    await checkWebGpu();
    await prepareLocalStorage([...loadingClients][0] || null);
    broadcastLoading('starting', { model: MODEL_ID, cacheKey: CACHE_KEY });

    return pipeline('text-generation', MODEL_ID, {
      dtype: 'q4f16',
      device: 'webgpu',
      progress_callback(event) {
        broadcastLoading('progress', {
          status: event && event.status ? event.status : 'loading',
          file: event && event.file ? String(event.file) : '',
          progress: event && Number.isFinite(event.progress) ? event.progress : null,
          loaded: event && Number.isFinite(event.loaded) ? event.loaded : null,
          total: event && Number.isFinite(event.total) ? event.total : null
        });
      }
    });
  })();

  try {
    generator = await loading;
    return generator;
  } catch (error) {
    generator = null;
    throw error;
  } finally {
    loading = null;
  }
}

async function startModel(clientId) {
  if (clientId) loadingClients.add(clientId);
  try {
    await loadModel();
    send('ready', {
      model: MODEL_ID,
      dtype: 'q4f16',
      device: 'webgpu',
      cacheKey: CACHE_KEY
    }, clientId);
  } catch (error) {
    send('error', {
      stage: 'load',
      message: error && error.message ? error.message : String(error)
    }, clientId);
  } finally {
    if (clientId) loadingClients.delete(clientId);
  }
}

async function solve(question, requestId, clientId) {
  if (!generator) {
    throw new Error('The maths model has not finished loading.');
  }

  const output = await generator([
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: String(question || '') }
  ], {
    max_new_tokens: 320,
    do_sample: false,
    repetition_penalty: 1.03
  });

  const generated = output && output[0] ? output[0].generated_text : null;
  let answer = '';

  if (Array.isArray(generated)) {
    const finalMessage = generated[generated.length - 1];
    answer = finalMessage && finalMessage.content ? finalMessage.content : '';
  } else if (typeof generated === 'string') {
    answer = generated;
  }

  if (!answer.trim()) {
    throw new Error('The model returned an empty response. Try rescanning the question.');
  }

  send('answer', { requestId, answer: answer.trim() }, clientId);
}

chrome.runtime.sendMessage({
  target: 'phantom-ai-client',
  type: 'booted',
  message: 'PHANTOM local maths runtime loaded in its extension document.'
}).catch(() => {});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target !== 'phantom-ai-host') return false;

  const clientId = message.clientId || null;

  if (message.type === 'load') {
    startModel(clientId);
    sendResponse({ ok: true, host: 'offscreen-document' });
    return false;
  }

  if (message.type === 'solve') {
    solve(message.question, message.requestId, clientId).catch((error) => {
      send('error', {
        stage: 'solve',
        requestId: message.requestId || null,
        message: error && error.message ? error.message : String(error)
      }, clientId);
    });
    sendResponse({ ok: true, host: 'offscreen-document' });
    return false;
  }

  sendResponse({ ok: false, error: 'Unknown PHANTOM AI command: ' + String(message.type || 'none') });
  return false;
});
