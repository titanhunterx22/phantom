# PHANTOM

PHANTOM is a maths-focused, local-first browser extension for Microsoft Edge. It detects visible maths questions on webpages, places compact answer bubbles near the questions when there is room, and uses a specialist local maths model for problems the built-in solver cannot handle.

ORACLE remains the general-purpose assistant. PHANTOM is deliberately focused on mathematics.

## Current build: 0.2.0

- Floating draggable PHANTOM bubble with an original monochrome mask mark.
- Redesigned glass-dark assistant panel and matching popup.
- Wider maths-question detection for arithmetic, algebra, percentages, geometry, statistics, probability, sequences and related topics.
- Non-overlapping answer placement. Bubbles avoid other answer bubbles, detected questions, the open PHANTOM panel and the floating control. When the page is too crowded, the answer remains available in the panel list instead of covering the question.
- Existing deterministic calculations remain the first choice for supported expressions and formula questions.
- Optional local Qwen maths reasoning for questions the deterministic solver cannot handle.
- Local model download controls and progress display.

## Build for Microsoft Edge

PHANTOM now bundles its inference runtime locally to comply with Manifest V3 extension security rules. You need Node.js 22.12 or later to build the extension.

1. Download or clone this repository.
2. Open a terminal in the repository folder.
3. Run npm install.
4. Run npm run build.
5. Open edge://extensions in Microsoft Edge and enable Developer mode.
6. Select Load unpacked and choose the generated dist folder.

After pulling future changes, run npm run build again, then select Reload on PHANTOM in edge://extensions.

## Local maths AI

PHANTOM uses onnx-community/Qwen2.5-Math-1.5B-Instruct through Transformers.js. The model is loaded in a dedicated local worker with the q4f16 quantisation and WebGPU. The first model setup downloads approximately 1.2 GB of model data from Hugging Face; subsequent visits can reuse the browser's local model cache.

To download and initialise it, open PHANTOM's floating bubble and select Load AI. The first download may take some time and needs a stable connection. Keep the tab open while it downloads and initialises.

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

PHANTOM requests local storage and access to Hugging Face model-file hosts so it can download the model weights and tokenizer/configuration files. It does not need a paid API key or a remote inference service. The content script reads visible page text locally to identify maths questions.

## Development

- src/solver.js: deterministic maths and formula solver.
- src/question-detector.js: visible maths-question detection.
- src/bubble-layout.js: collision-aware answer-bubble placement.
- src/ai-worker.js: local Qwen maths inference worker source.
- src/content.js: page scan, UI, model lifecycle and answer rendering.
- src/overlay.css: floating bubble, panel and answer-bubble styling.
- assets/phantom-mark.svg: PHANTOM logo mark.
- scripts/build.mjs: copies the extension and bundles the local AI runtime into dist.
- tests/: solver and bubble-layout tests.

Run npm test to execute the deterministic solver and layout tests. The model itself still needs to be tested in the target Edge installation and on the user's GPU.