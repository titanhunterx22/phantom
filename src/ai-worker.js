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

// Edge extension CSP blocks Blob-backed WebAssembly workers. Keep ONNX helper WASM single-threaded; model inference remains on WebGPU.
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;

function send(type, extra = {}, clientId = null) {
  self.postMessage({ type, clientId, ...extra });
}

function broadcastLoading(type, extra = {}) {
  for (const clientId of loadingClients) send(type, extra, clientId);
}

async function prepareLocalStorage(clientId) {
  const storage = self.navigator && self.navigator.storage;
  if (!storage) return;

  let persistent = false;
  try {
    if (typeof storage.persist === 'function') persistent = await storage.persist();
  } catch (_) {
    // Extension storage persistence can be browser-managed.
  }

  try {
    if (typeof storage.estimate === 'function') {
      const estimate = await storage.estimate();
      const available = Number.isFinite(estimate.quota) && Number.isFinite(estimate.usage)
        ? Math.max(0, estimate.quota - estimate.usage)
        : null;
      send('storage', {
        persistent,
        usage: Number.isFinite(estimate.usage) ? estimate.usage : null,
        quota: Number.isFinite(estimate.quota) ? estimate.quota : null,
        available
      }, clientId);
      if (available !== null && available < REQUIRED_BYTES) {
        throw new Error('There may not be enough browser storage for Qwen Maths. Free up at least 1.5 GB and try again.');
      }
    }
  } catch (error) {
    if (error && /not enough browser storage/.test(error.message || '')) throw error;
    // A storage estimate is advisory; the model loader reports actual quota failures.
  }
}

send('booted', { message: 'PHANTOM maths worker started' });

async function loadModel() {
  if (generator) return generator;
  if (loading) return loading;

  if (!self.navigator || !self.navigator.gpu) {
    throw new Error('WebGPU is unavailable in PHANTOM’s extension worker. Update Edge and check graphics acceleration.');
  }

  loading = (async () => {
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
    loadingClients.clear();
  }
}

async function solve(question, requestId, clientId) {
  if (!generator) throw new Error('The maths model has not finished loading.');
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
  if (!answer.trim()) throw new Error('The model returned an empty response. Try rescanning the question.');
  send('answer', { requestId, answer: answer.trim() }, clientId);
}

self.addEventListener('message', async (event) => {
  const data = event.data || {};
  const clientId = data.clientId || null;
  try {
    if (data.type === 'load') {
      if (clientId) loadingClients.add(clientId);
      await loadModel();
      send('ready', { model: MODEL_ID, dtype: 'q4f16', device: 'webgpu', cacheKey: CACHE_KEY }, clientId);
    } else if (data.type === 'solve') {
      await solve(data.question, data.requestId, clientId);
    }
  } catch (error) {
    send('error', {
      requestId: data.requestId || null,
      stage: data.type || 'unknown',
      message: error && error.message ? error.message : String(error)
    }, clientId);
  }
});
