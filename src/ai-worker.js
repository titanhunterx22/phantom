import { env, pipeline } from '@huggingface/transformers';

const MODEL_ID = 'onnx-community/Qwen2.5-Math-1.5B-Instruct';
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

env.allowRemoteModels = true;
env.useBrowserCache = true;

function send(type, extra) {
  self.postMessage({ type, ...extra });
}

async function loadModel() {
  if (generator) return generator;
  if (loading) return loading;
  if (!self.navigator || !self.navigator.gpu) {
    throw new Error('WebGPU is not available in this Edge context. Check that Edge graphics acceleration is enabled and update Edge.');
  }

  loading = pipeline('text-generation', MODEL_ID, {
    dtype: 'q4f16',
    device: 'webgpu',
    progress_callback(event) {
      send('progress', {
        status: event && event.status ? event.status : 'loading',
        file: event && event.file ? String(event.file) : '',
        progress: event && Number.isFinite(event.progress) ? event.progress : null,
        loaded: event && Number.isFinite(event.loaded) ? event.loaded : null,
        total: event && Number.isFinite(event.total) ? event.total : null
      });
    }
  });

  try {
    generator = await loading;
    send('ready', { model: MODEL_ID, dtype: 'q4f16', device: 'webgpu' });
    return generator;
  } catch (error) {
    generator = null;
    throw error;
  } finally {
    loading = null;
  }
}

async function solve(question, requestId) {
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
  send('answer', { requestId, answer: answer.trim() });
}

self.addEventListener('message', async (event) => {
  const data = event.data || {};
  try {
    if (data.type === 'load') {
      await loadModel();
    } else if (data.type === 'solve') {
      await solve(data.question, data.requestId);
    }
  } catch (error) {
    send('error', {
      requestId: data.requestId || null,
      stage: data.type || 'unknown',
      message: error && error.message ? error.message : String(error)
    });
  }
});