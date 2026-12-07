# PHANTOM

PHANTOM is a maths-focused, local-first browser extension for Microsoft Edge. It detects visible maths questions on webpages, places compact answer bubbles near the questions when there is room, and uses a specialist local maths model for problems the built-in solver cannot handle.

ORACLE remains the general-purpose assistant. PHANTOM is deliberately focused on mathematics.

## Current build: 0.4.1

- Floating draggable PHANTOM bubble with an original monochrome mask mark.
- Redesigned glass-dark assistant panel and matching popup.
- Wider maths-question detection for arithmetic, algebra, percentages, geometry, statistics, probability, sequences and related topics.
- Non-overlapping answer placement. Bubbles avoid other answer bubbles, detected questions, the open PHANTOM panel and the floating control. When the page is too crowded, the answer remains available in the panel list instead of covering the question.
- Existing deterministic calculations remain the first choice for supported expressions and formula questions.
- Optional local Qwen maths reasoning for questions the deterministic solver cannot handle.
- First-run AI installation directly from the PHANTOM panel, with download progress, Edge Cache Storage reuse and local storage checks.
- An internal offscreen extension document owns the WebGPU worker, so the webpage content script never tries to start a cross-origin extension worker. The host relays progress through runtime messages; persistent AI status is written by the service worker.
- Repeat visits can start the already-cached model without downloading it again.
- Local model download controls and progress display.

## Install the ready-built Microsoft Edge version

You do not need Node.js or a terminal to install the normal PHANTOM download.

1. Open the repository's [Actions page](https://github.com/titanhunterx22/phantom/actions).
2. Open the latest successful **Validate and package PHANTOM** run on the main branch.
3. Scroll to **Artifacts** and download **PHANTOM-Edge**.
4. Extract the downloaded ZIP to a normal folder on your computer.
5. Open edge://extensions in Microsoft Edge and enable Developer mode.
6. If you already loaded an older PHANTOM folder, remove that old entry first.
7. Select **Load unpacked** and choose the extracted PHANTOM-Edge folder (the folder containing manifest.json).

The downloaded package already includes the bundled local AI runtime and its internal WebGPU host. If initialisation fails, the dashboard displays the startup error so it can be diagnosed. ONNX WASM threading is limited to one helper thread to remain compatible with Edge's strict extension worker policy. You do not need to run npm install or npm run build. After a new repository update, download the newest successful PHANTOM-Edge artifact and load that folder in Edge.

For developers who want to build from source, install Node.js 22.12 or later, then run npm install followed by npm run build. The generated extension is in dist/.

## Local maths AI

PHANTOM uses onnx-community/Qwen2.5-Math-1.5B-Instruct through Transformers.js. The model is loaded in a dedicated local worker created by PHANTOM's bundled offscreen extension document, with the q4f16 quantisation and WebGPU. The worker is not created by the webpage content script, avoiding cross-origin worker restrictions. Its ONNX WebAssembly helper is forced to one thread with proxy workers disabled, avoiding Blob-backed workers blocked by Edge extension CSP; WebGPU remains the model execution provider. The first model setup downloads approximately 1.2 GB of model data from Hugging Face; subsequent visits can reuse the browser's local model cache.

To install and initialise it, open PHANTOM's floating bubble and select Install Maths AI. PHANTOM downloads the model files directly from inside its own panel, reports download progress, and stores them in Edge's Cache Storage. On later visits the button changes to Start Maths AI and the cached files are reused. You do not need Node.js, Python, a terminal, a separate model downloader, an API key or an AI application. The first download needs an internet connection; subsequent inference can run offline as long as Edge retains the browser cache.

Page text and inference stay in the browser. PHANTOM downloads model files and configuration from Hugging Face, but it does not send the questions to a paid inference API. If WebGPU is unavailable or the model cannot fit in available memory, PHANTOM reports that failure rather than pretending the question was solved.

The Qwen2.5-Math model is specialised for maths, not general conversation. It can provide more flexible reasoning than the built-in formula solver, but generated explanations can still contain mistakes. Check important work, especially multi-step algebra and questions involving diagrams. For supported calculations, PHANTOM keeps the deterministic solver as its first choice.

## What the built-in solver supports

- Arithmetic expressions with brackets and the operators +, -, *, / and ^.
- Linear equations in one unknown, such as 2x + 3 = 11 (nonlinear equations are left to the local maths model).
- Work done: W = F × d.
- Average speed: v = d ÷ t.
- Force: F = m × a.
- Weight: F = m × g, using g = 9.81 N/kg.
- Gravitational potential energy: GPE = m × g × h.
- Kinetic energy: KE = ½mv².

The detector is heuristic and will not recognise every website layout or every question. It avoids common form controls and editable fields. Unsupported or ambiguous questions are not assigned invented deterministic answers.

## Permissions and privacy

PHANTOM requests local storage and access to Hugging Face model-file hosts so it can download the model weights and tokenizer/configuration files from within the interface. The model is cached in Edge's browser storage; the browser may still evict cached site data under storage pressure. PHANTOM does not need a paid API key or a remote inference service. The content script reads visible page text locally to identify maths questions.

## Development

- src/solver.js: deterministic maths and formula solver.
- src/question-detector.js: visible maths-question detection.
- src/bubble-layout.js: collision-aware answer-bubble placement.
- src/ai-worker.js: local Qwen maths inference worker source.
- src/ai-host.html and src/ai-host.js: internal offscreen extension document that owns and relays the WebGPU worker.
- src/content.js: page scan, UI, model lifecycle and answer rendering.
- src/overlay.css: floating bubble, panel and answer-bubble styling.
- assets/phantom-mark.svg: PHANTOM logo mark.
- scripts/build.mjs: copies the extension and bundles the local AI runtime into dist.
- tests/: solver and bubble-layout tests.

Run npm test to execute the deterministic solver and layout tests. The model itself still needs to be tested in the target Edge installation and on the user's GPU.