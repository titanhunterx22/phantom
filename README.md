# PHANTOM

PHANTOM is a local-first browser assistant for Microsoft Edge and Chromium browsers. It places a small draggable holographic bubble over webpages, detects supported maths and introductory physics questions, and displays solution cards beside the source questions.

## Current build: 0.1.0

The first milestone includes:

- Manifest V3 extension foundation.
- Floating, draggable glass-style PHANTOM orb.
- Expandable assistant panel with scan status and detected-question list.
- Automatic page scanning for common maths and physics question patterns.
- Answer cards anchored to detected questions and repositioned while scrolling.
- Deterministic arithmetic and selected introductory physics calculations.
- Step-by-step explanations for supported calculations.
- Extension popup to enable or disable PHANTOM.
- Local browser storage for the enabled state and orb position.

## Install in Microsoft Edge

1. Download or clone this repository.
2. Open edge://extensions.
3. Turn on Developer mode.
4. Select Load unpacked.
5. Choose the repository folder containing manifest.json.
6. Open a normal webpage containing a supported maths or physics question.

For changes pulled from GitHub, return to edge://extensions and select Reload on PHANTOM.

## What the first solver supports

The deterministic solver currently supports:

- Arithmetic expressions with brackets and the operators +, -, *, / and ^.
- Linear equations in one unknown, such as 2x + 3 = 11 (nonlinear equations are explicitly left unsupported).
- Work done: W = F × d.
- Average speed: v = d ÷ t.
- Force: F = m × a.
- Weight: F = m × g, using g = 9.81 N/kg.
- Gravitational potential energy: GPE = m × g × h.
- Kinetic energy: KE = ½mv².

The question detector is heuristic. It will not recognise every layout or every way of wording a question. Unsupported questions are labelled as detected but not solved; PHANTOM must not invent an answer.

## Local AI status

This starter build does not yet bundle a language model. Its current answers come from deterministic, in-browser rules and formula calculations. No paid API or external inference service is used.

The next AI milestone is a locally downloaded model running in a dedicated worker, with explicit model download/storage controls and a graceful fallback when WebGPU is unavailable. Model selection and device compatibility should be tested before choosing a default model.

## Privacy and permissions

PHANTOM currently requests only the extension storage permission. Its content script runs on ordinary HTTP and HTTPS webpages to read visible page text and position answer cards. Page text is processed locally in the browser and is not sent to a remote server.

The current detector avoids common form controls and editable fields. This is an initial safeguard, not a substitute for a full site exclusion and privacy-controls system.

## Project structure

- src/background.js: default local settings.
- src/solver.js: safe arithmetic parser and introductory physics formula solver.
- src/question-detector.js: visible page question detection.
- src/content.js: floating interface, automatic scanning and anchored answer cards.
- src/overlay.css: isolated holographic interface styles.
- src/popup.html, popup.css and popup.js: extension controls.

## Development notes

This is an early development build, not a finished AI tutor. Test it on representative pages and report false detections, missing questions, incorrect positioning or calculation issues before expanding the solver.
