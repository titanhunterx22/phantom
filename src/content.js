(function () {
  'use strict';

  if (window.__PHANTOM_BOOTED__) return;
  window.__PHANTOM_BOOTED__ = true;

  const ROOT_ID = 'phantom-extension-root';
  const LOGO_URL = chrome.runtime.getURL('assets/phantom-mark.svg');
  const state = {
    enabled: true,
    expanded: false,
    questions: [],
    cards: new Map(),
    paused: false,
    dragging: false,
    position: null,
    aiReady: false,
    aiInstalled: false,
    aiLoading: false,
    aiQueueRunning: false,
    autoAnswers: true,
    showAnswerBubbles: true,
    lastScanAt: 0
  };

  const aiClientId = (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function')
    ? globalThis.crypto.randomUUID()
    : 'phantom-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  let aiRequestCounter = 0;
  const aiPending = new Map();

  const host = document.createElement('div');
  host.id = ROOT_ID;
  host.setAttribute('aria-live', 'polite');
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = chrome.runtime.getURL('src/overlay.css');
  shadow.appendChild(stylesheet);

  const root = document.createElement('div');
  root.className = 'phantom-root';
  shadow.appendChild(root);

  const orb = document.createElement('button');
  orb.className = 'phantom-orb';
  orb.type = 'button';
  orb.title = 'Open PHANTOM maths assistant';
  orb.setAttribute('aria-label', 'Open PHANTOM maths assistant');
  orb.innerHTML = '<span class="orb-aura"></span><img class="orb-mark" alt="" src="' + LOGO_URL + '"><span class="orb-spark"></span>';
  root.appendChild(orb);

  const panel = document.createElement('section');
  panel.className = 'phantom-panel is-hidden';
  panel.setAttribute('aria-label', 'PHANTOM maths assistant');
  panel.innerHTML =
    '<header class="panel-header">' +
      '<div class="brand-lockup"><span class="brand-mark-wrap"><img class="brand-mark" alt="" src="' + LOGO_URL + '"></span><div><div class="brand-name">PHANTOM</div><div class="brand-subtitle">MATHS INTELLIGENCE</div></div></div>' +
      '<button class="icon-button close-panel" type="button" aria-label="Close panel">×</button>' +
    '</header>' +
    '<div class="panel-status"><span class="status-dot"></span><span class="status-label">Initialising maths scan</span></div>' +
    '<div class="scan-summary"><div><strong class="question-count">0</strong><span>QUESTIONS</span></div><div><strong class="solved-count">0</strong><span>SOLVED</span></div></div>' +
    '<section class="model-card" aria-label="Local maths AI">' +
      '<div class="model-heading"><div><strong>QWEN MATHS · 1.5B</strong><small class="model-state">Checking local install…</small></div><span class="model-chip">LOCAL</span></div>' +
      '<div class="model-progress" aria-hidden="true"><span class="model-progress-fill"></span></div>' +
      '<div class="model-actions"><small class="model-hint">Downloads once and stays in Edge browser cache</small><button class="model-button" type="button" disabled>Checking…</button></div>' +
    '</section>' +
    '<div class="panel-section-title">DETECTED MATHS <span class="section-line"></span></div>' +
    '<div class="question-list"><div class="empty-state">PHANTOM is looking for maths problems on this page.</div></div>' +
    '<footer class="panel-footer"><button class="secondary-button scan-toggle" type="button">Pause scanning</button><button class="primary-button rescan-button" type="button">Rescan page <span>↻</span></button></footer>' +
    '<div class="panel-note">Page text and model inference stay on this device. Open this list when the page is too crowded for a bubble.</div>';
  root.appendChild(panel);

  const cardLayer = document.createElement('div');
  cardLayer.className = 'answer-layer';
  root.appendChild(cardLayer);

  const statusLabel = panel.querySelector('.status-label');
  const questionCount = panel.querySelector('.question-count');
  const solvedCount = panel.querySelector('.solved-count');
  const questionList = panel.querySelector('.question-list');
  const scanToggle = panel.querySelector('.scan-toggle');
  const modelButton = panel.querySelector('.model-button');
  const modelState = panel.querySelector('.model-state');
  const modelProgressFill = panel.querySelector('.model-progress-fill');
  const modelHint = panel.querySelector('.model-hint');

  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (typeof text === 'string') element.textContent = text;
    return element;
  }

  function setModelStatus(message, progress) {
    modelState.textContent = message;
    if (Number.isFinite(progress)) {
      const normalized = progress > 0 && progress <= 1 ? progress * 100 : progress;
      modelProgressFill.style.width = Math.max(0, Math.min(100, normalized)) + '%';
    }
  }

  function updateModelInstallUI() {
    if (state.aiReady) {
      modelButton.disabled = true;
      modelButton.textContent = 'AI ready';
      modelHint.textContent = 'Installed and cached on this device';
      setModelStatus('Ready · running locally', 100);
      return;
    }
    if (state.aiLoading) return;
    modelButton.disabled = false;
    modelButton.textContent = state.aiInstalled ? 'Start Maths AI' : 'Install Maths AI';
    modelHint.textContent = state.aiInstalled
      ? 'Already installed. Start it from this device’s local cache.'
      : 'One-time download · about 1.21 GB of model weights';
    setModelStatus(state.aiInstalled ? 'Installed locally · ready to start' : 'Not installed · install from PHANTOM');
  }

  function failPendingAi(message) {
    for (const [id, pending] of aiPending.entries()) {
      aiPending.delete(id);
      pending.reject(new Error(message));
    }
  }

  function handleAiMessage(data) {
    if (!data || data.target !== 'phantom-ai-client' || data.clientId !== aiClientId) return;

    if (data.type === 'storage') {
      if (Number.isFinite(data.available)) {
        const gb = (data.available / 1_000_000_000).toFixed(1);
        modelHint.textContent = 'Checking device storage · ' + gb + ' GB available';
      }
      return;
    }

    if (data.type === 'starting') {
      setModelStatus(state.aiInstalled ? 'Starting from local cache' : 'Preparing first download');
      return;
    }

    if (data.type === 'progress') {
      const progress = Number.isFinite(data.progress) ? data.progress : null;
      const file = data.file ? String(data.file).split('/').pop() : '';
      const percentage = Number.isFinite(progress)
        ? ' · ' + Math.round(progress > 1 ? progress : progress * 100) + '%'
        : '';
      setModelStatus(file ? 'Downloading ' + file + percentage : 'Downloading model files' + percentage, progress);
      if (file) modelHint.textContent = 'PHANTOM is downloading the AI directly into Edge’s local cache';
      return;
    }

    if (data.type === 'ready') {
      state.aiReady = true;
      state.aiInstalled = true;
      state.aiLoading = false;
      chrome.storage.local.set({ mathModelInstalled: true });
      modelButton.disabled = true;
      modelButton.textContent = 'AI ready';
      modelHint.textContent = 'Installed and cached on this device';
      modelProgressFill.style.width = '100%';
      setModelStatus('Ready · running locally', 100);
      solveQueuedQuestions();
      return;
    }

    if (data.type === 'answer') {
      const pending = aiPending.get(data.requestId);
      if (pending) {
        aiPending.delete(data.requestId);
        pending.resolve(data.answer);
      }
      return;
    }

    if (data.type === 'error') {
      const pending = data.requestId ? aiPending.get(data.requestId) : null;
      if (pending) {
        aiPending.delete(data.requestId);
        pending.reject(new Error(data.message || 'The local maths model failed.'));
      }

      if (data.stage === 'solve' && pending && state.aiReady) {
        setModelStatus('Question could not be solved · ' + (data.message || 'Try again'));
        modelHint.textContent = 'The local model is still loaded. Rescan the question to retry.';
        return;
      }

      state.aiReady = false;
      state.aiLoading = false;
      if (data.stage === 'worker') failPendingAi(data.message || 'The PHANTOM AI worker stopped.');
      modelButton.disabled = false;
      modelButton.textContent = state.aiInstalled ? 'Retry start' : 'Retry install';
      setModelStatus('Setup failed · ' + (data.message || 'Unknown error'));
      modelHint.textContent = 'PHANTOM could not start its bundled local AI host. Reload PHANTOM and retry; no separate runtime installation is needed.';
    }
  }

  chrome.runtime.onMessage.addListener(handleAiMessage);

  function sendAiCommand(command) {
    return chrome.runtime.sendMessage({
      target: 'phantom-ai-background',
      clientId: aiClientId,
      ...command
    }).then((response) => {
      if (!response || !response.ok) {
        throw new Error(response && response.error
          ? response.error
          : 'PHANTOM did not receive a response from its internal AI host.');
      }
      return response;
    });
  }

  async function loadAiModel() {
    if (state.aiReady || state.aiLoading) return;
    state.aiLoading = true;
    modelButton.disabled = true;
    modelButton.textContent = state.aiInstalled ? 'Starting…' : 'Installing…';
    modelProgressFill.style.width = '4%';
    modelHint.textContent = state.aiInstalled
      ? 'Starting the model from this device’s local cache'
      : 'Downloading Qwen directly inside PHANTOM. Keep this tab open.';
    setModelStatus(state.aiInstalled ? 'Starting local model' : 'Starting first-time download');

    try {
      await sendAiCommand({ type: 'load' });
    } catch (error) {
      state.aiLoading = false;
      modelButton.disabled = false;
      modelButton.textContent = state.aiInstalled ? 'Retry start' : 'Retry install';
      setModelStatus('Could not start local AI · ' + (error.message || String(error)));
      modelHint.textContent = 'The bundled runtime is part of PHANTOM. Reload the extension and try again; you do not need to install anything separately.';
    }
  }

  function askAi(question) {
    return new Promise((resolve, reject) => {
      if (!state.aiReady) {
        reject(new Error('Load the Qwen maths model first.'));
        return;
      }
      const requestId = ++aiRequestCounter;
      aiPending.set(requestId, { resolve, reject });
      sendAiCommand({ type: 'solve', requestId, question }).catch((error) => {
        const pending = aiPending.get(requestId);
        if (pending) {
          aiPending.delete(requestId);
          pending.reject(error);
        }
      });
    });
  }

  function extractFinalAnswer(text) {
    const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const match = lines[index].match(/^(?:\*\*)?final answer(?:\*\*)?\s*[:\-]\s*(.+)$/i);
      if (match && match[1]) {
        const answer = match[1].replace(/\*\*/g, '').trim();
        return answer.length > 72 ? answer.slice(0, 69) + '…' : answer;
      }
    }
    const last = lines.length ? lines[lines.length - 1].replace(/\*\*/g, '') : '';
    return last.length > 72 ? last.slice(0, 69) + '…' : (last || 'View working');
  }

  function setOrbPosition(x, y) {
    const margin = 14;
    const size = 56;
    const left = Math.max(margin, Math.min(window.innerWidth - size - margin, x));
    const top = Math.max(margin, Math.min(window.innerHeight - size - margin, y));
    state.position = { left, top };
    orb.style.left = left + 'px';
    orb.style.top = top + 'px';
    orb.style.right = 'auto';
    orb.style.bottom = 'auto';
    positionPanel();
  }

  function positionPanel() {
    if (!state.position) return;
    const width = Math.min(360, window.innerWidth - 24);
    const height = Math.min(540, window.innerHeight - 24);
    let left = state.position.left + 66;
    if (left + width > window.innerWidth - 12) left = state.position.left - width - 12;
    left = Math.max(12, Math.min(window.innerWidth - width - 12, left));
    let top = state.position.top + 4;
    if (top + height > window.innerHeight - 12) top = window.innerHeight - height - 12;
    top = Math.max(12, top);
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  }

  function togglePanel(force) {
    state.expanded = typeof force === 'boolean' ? force : !state.expanded;
    panel.classList.toggle('is-hidden', !state.expanded);
    orb.classList.toggle('is-active', state.expanded);
    if (state.expanded) positionPanel();
    updatePositions();
  }

  function createAnswerCard(question, solution, index) {
    const card = make('button', 'answer-card');
    card.type = 'button';
    card.setAttribute('aria-expanded', 'false');
    card.setAttribute('aria-label', 'PHANTOM answer for question ' + (index + 1));

    const isAiSolved = solution.status === 'ai-solved';
    const isSolved = solution.status === 'solved' || isAiSolved;
    const eyebrow = make('span', 'answer-eyebrow', (isAiSolved ? 'QWEN MATHS' : 'PHANTOM') + ' · Q' + (index + 1));
    const headline = make('span', 'answer-headline');
    const subline = make('span', 'answer-subline');

    if (isAiSolved) {
      headline.textContent = solution.answer || 'Solution ready';
      subline.textContent = 'Local maths reasoning · open for working';
      card.classList.add('is-solved', 'is-ai-solved');
    } else if (solution.status === 'solved') {
      headline.textContent = solution.answer;
      subline.textContent = solution.title;
      card.classList.add('is-solved');
    } else {
      headline.textContent = 'Needs maths reasoning';
      subline.textContent = 'Open PHANTOM to load the local AI';
      card.classList.add('is-pending');
    }

    const details = make('div', 'answer-details');
    if (isAiSolved) {
      details.appendChild(make('div', 'answer-ai-text', solution.text));
    } else if (solution.status === 'solved') {
      details.appendChild(make('div', 'answer-formula', solution.formula));
      const list = make('ol', 'answer-steps');
      (solution.steps || []).forEach((step) => list.appendChild(make('li', '', step)));
      details.appendChild(list);
    } else {
      details.appendChild(make('p', 'unsupported-copy', solution.reason));
      details.appendChild(make('p', 'unsupported-copy', 'Load Qwen Maths to work through questions the formula solver cannot handle.'));
    }

    card.append(eyebrow, headline, subline, details);
    card.addEventListener('click', () => {
      const open = card.classList.toggle('is-expanded');
      card.setAttribute('aria-expanded', String(open));
      updatePositions();
    });

    cardLayer.appendChild(card);
    return card;
  }

  function updatePositions() {
    if (!state.showAnswerBubbles) {
      state.questions.forEach((item) => {
        if (!item.card) return;
        item.card.style.visibility = 'hidden';
        item.card.style.pointerEvents = 'none';
        item.card.setAttribute('aria-hidden', 'true');
      });
      return;
    }
    if (!globalThis.PHANTOM_LAYOUT || !state.questions.length) return;

    const questionObstacles = state.questions
      .filter((item) => item.question.element && item.question.element.isConnected)
      .map((item) => {
        const rect = item.question.element.getBoundingClientRect();
        return {
          id: item.layoutId,
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height
        };
      });

    const obstacles = questionObstacles.slice();
    if (state.expanded) {
      const panelRect = panel.getBoundingClientRect();
      obstacles.push({
        id: 'panel',
        left: panelRect.left,
        top: panelRect.top,
        right: panelRect.right,
        bottom: panelRect.bottom,
        width: panelRect.width,
        height: panelRect.height
      });
    }
    const orbRect = orb.getBoundingClientRect();
    obstacles.push({
      id: 'orb',
      left: orbRect.left,
      top: orbRect.top,
      right: orbRect.right,
      bottom: orbRect.bottom,
      width: orbRect.width,
      height: orbRect.height
    });

    const items = state.questions.map((item) => {
      const anchor = item.question.element.getBoundingClientRect();
      return {
        id: item.layoutId,
        anchor: {
          left: anchor.left,
          top: anchor.top,
          right: anchor.right,
          bottom: anchor.bottom,
          width: anchor.width,
          height: anchor.height
        },
        width: item.card.classList.contains('is-expanded') ? 286 : 184,
        height: Math.max(64, item.card.offsetHeight || 68)
      };
    });

    const placements = globalThis.PHANTOM_LAYOUT.arrange(
      items,
      obstacles,
      { width: window.innerWidth, height: window.innerHeight },
      12
    );

    placements.forEach((placement) => {
      const item = state.questions.find((candidate) => candidate.layoutId === placement.id);
      if (!item || !item.card) return;
      item.card.style.visibility = placement.visible ? 'visible' : 'hidden';
      item.card.style.pointerEvents = placement.visible ? 'auto' : 'none';
      item.card.setAttribute('aria-hidden', String(!placement.visible));
      if (placement.visible) {
        item.card.style.left = placement.left + 'px';
        item.card.style.top = placement.top + 'px';
      }
    });
  }

  function renderQuestionList() {
    questionList.replaceChildren();
    if (!state.questions.length) {
      questionList.appendChild(make('div', 'empty-state',
        'No maths questions detected yet. Try a worksheet with equations, calculations or word problems.'));
      return;
    }

    state.questions.forEach((item, index) => {
      const row = make('button', 'question-row');
      row.type = 'button';
      const number = make('span', 'question-number', String(index + 1).padStart(2, '0'));
      const copy = make('span', 'question-copy');
      const label = item.solution.status === 'solved' || item.solution.status === 'ai-solved'
        ? item.solution.answer
        : (item.aiQueued ? 'Qwen is working through this…' : 'Detected · maths AI needed');
      copy.appendChild(make('strong', '', item.question.text.length > 62 ? item.question.text.slice(0, 59) + '…' : item.question.text));
      copy.appendChild(make('small', '', label));
      row.append(number, copy, make('span', 'row-arrow', '↗'));
      row.addEventListener('click', () => {
        if (item.question.element && item.question.element.isConnected) {
          item.question.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (item.card) {
          item.card.classList.add('is-expanded');
          item.card.setAttribute('aria-expanded', 'true');
          updatePositions();
        }
      });
      questionList.appendChild(row);
    });
  }

  function updateSummary() {
    const solved = state.questions.filter((item) =>
      item.solution.status === 'solved' || item.solution.status === 'ai-solved'
    ).length;
    questionCount.textContent = String(state.questions.length);
    solvedCount.textContent = String(solved);
    statusLabel.textContent = state.paused ? 'Scanning paused' :
      (state.questions.length ? 'Maths scan complete' : 'Monitoring this page');
    panel.querySelector('.status-dot').classList.toggle('is-paused', state.paused);
    renderQuestionList();
    persistDashboardSnapshot(solved);
  }

  function persistDashboardSnapshot(solvedCount) {
    const snapshot = {
      pageTitle: String(document.title || 'Untitled page').slice(0, 180),
      pageUrl: location.origin + location.pathname,
      lastScanAt: state.lastScanAt || Date.now(),
      detectedCount: state.questions.length,
      solvedCount,
      questions: state.questions.slice(0, 60).map((item) => ({
        text: String(item.question.text || '').slice(0, 1000),
        status: item.solution.status || 'detected',
        answer: String(item.solution.answer || '').slice(0, 400),
        detail: String(item.solution.text || item.solution.formula || item.solution.reason || '').slice(0, 1600),
        source: item.solution.status === 'ai-solved' ? 'Qwen Maths' : (item.solution.status === 'solved' ? 'PHANTOM Solver' : 'Awaiting maths AI')
      }))
    };
    chrome.storage.local.set({ phantomDashboard: snapshot });
  }

  async function solveQueuedQuestions() {
    if (!state.aiReady || !state.autoAnswers || state.aiQueueRunning || state.paused) return;
    state.aiQueueRunning = true;
    try {
      while (state.aiReady && !state.paused) {
        const item = state.questions.find((candidate) =>
          candidate.solution.status === 'unsupported' && !candidate.aiQueued && !candidate.aiFailed
        );
        if (!item) break;

        item.aiQueued = true;
        const index = state.questions.indexOf(item);
        setModelStatus('Solving question ' + (index + 1) + ' locally');
        updateSummary();
        try {
          const answer = await askAi(item.question.text);
          item.solution = {
            status: 'ai-solved',
            title: 'Qwen maths reasoning',
            answer: extractFinalAnswer(answer),
            text: answer
          };
          if (item.card) item.card.remove();
          item.card = createAnswerCard(item.question, item.solution, index);
          updateSummary();
          updatePositions();
        } catch (error) {
          item.solution = { status: 'unsupported', reason: error.message || 'The local model could not solve this question.' };
          item.aiFailed = true;
          if (item.card) item.card.remove();
          item.card = createAnswerCard(item.question, item.solution, index);
          updateSummary();
          updatePositions();
        } finally {
          item.aiQueued = false;
        }
      }
    } finally {
      state.aiQueueRunning = false;
      if (state.aiReady) setModelStatus('Ready · Qwen maths running locally', 100);
    }
  }

  function scanPage() {
    if (!state.enabled || state.paused) return;
    state.lastScanAt = Date.now();

    const previous = new Map(state.questions.map((item) => [item.question.text.toLowerCase(), item]));
    const detected = globalThis.PHANTOM_DETECTOR.scan(document);
    const next = [];

    for (const question of detected) {
      const key = question.text.toLowerCase();
      const existing = previous.get(key);
      const item = existing || {
        question,
        solution: globalThis.PHANTOM_SOLVER.solve(question.text),
        aiQueued: false,
        aiFailed: false
      };
      item.question = question;
      item.layoutId = next.length + 1;
      next.push(item);
    }

    cardLayer.replaceChildren();
    state.cards.clear();
    state.questions = next;

    next.forEach((item, index) => {
      item.card = createAnswerCard(item.question, item.solution, index);
      state.cards.set(item.question.element, item);
    });

    updateSummary();
    updatePositions();
    solveQueuedQuestions();
  }

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) window.clearTimeout(scanTimer);
    scanTimer = window.setTimeout(scanPage, 650);
  }

  function setEnabled(enabled) {
    state.enabled = Boolean(enabled);
    host.style.display = state.enabled ? '' : 'none';
    if (state.enabled) scheduleScan();
  }

  modelButton.addEventListener('click', loadAiModel);
  orb.addEventListener('click', () => {
    if (!state.dragging) togglePanel();
  });

  panel.querySelector('.close-panel').addEventListener('click', () => togglePanel(false));
  panel.querySelector('.rescan-button').addEventListener('click', () => {
    statusLabel.textContent = 'Scanning page…';
    state.questions.forEach((item) => { item.aiFailed = false; });
    scanPage();
    solveQueuedQuestions();
  });

  scanToggle.addEventListener('click', () => {
    state.paused = !state.paused;
    scanToggle.textContent = state.paused ? 'Resume scanning' : 'Pause scanning';
    if (state.paused) {
      statusLabel.textContent = 'Scanning paused';
    } else {
      scanPage();
      solveQueuedQuestions();
    }
    updateSummary();
  });

  let dragStart = null;
  orb.addEventListener('pointerdown', (event) => {
    dragStart = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      left: state.position ? state.position.left : window.innerWidth - 78,
      top: state.position ? state.position.top : window.innerHeight - 78,
      moved: false
    };
    orb.setPointerCapture(event.pointerId);
  });

  orb.addEventListener('pointermove', (event) => {
    if (!dragStart || !(event.buttons & 1)) return;
    const dx = event.clientX - dragStart.pointerX;
    const dy = event.clientY - dragStart.pointerY;
    if (Math.abs(dx) + Math.abs(dy) > 5) {
      dragStart.moved = true;
      state.dragging = true;
      setOrbPosition(dragStart.left + dx, dragStart.top + dy);
    }
  });

  orb.addEventListener('pointerup', () => {
    if (dragStart && dragStart.moved) {
      window.setTimeout(() => { state.dragging = false; }, 80);
      chrome.storage.local.set({ orbPosition: state.position });
    }
    dragStart = null;
  });

  window.addEventListener('scroll', updatePositions, { passive: true });
  window.addEventListener('resize', () => {
    if (state.position) setOrbPosition(state.position.left, state.position.top);
    updatePositions();
  }, { passive: true });

  const observer = new MutationObserver((records) => {
    const pageChanged = records.some((record) => !host.contains(record.target));
    if (pageChanged) scheduleScan();
  });

  function start() {
    chrome.storage.local.get(
      { enabled: true, autoAnswers: true, showAnswerBubbles: true, orbPosition: null, mathModelInstalled: false },
      (settings) => {
        state.position = settings.orbPosition;
        state.autoAnswers = Boolean(settings.autoAnswers);
        state.showAnswerBubbles = settings.showAnswerBubbles !== false;
        state.aiInstalled = Boolean(settings.mathModelInstalled);
        updateModelInstallUI();
        if (state.position) setOrbPosition(state.position.left, state.position.top);
        else setOrbPosition(window.innerWidth - 78, window.innerHeight - 78);
        setEnabled(settings.enabled);
      }
    );

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.enabled) setEnabled(changes.enabled.newValue);
      if (changes.autoAnswers) {
        state.autoAnswers = Boolean(changes.autoAnswers.newValue);
        if (state.autoAnswers) solveQueuedQuestions();
      }
      if (changes.showAnswerBubbles) {
        state.showAnswerBubbles = Boolean(changes.showAnswerBubbles.newValue);
        updatePositions();
      }
      if (changes.mathModelInstalled) {
        state.aiInstalled = Boolean(changes.mathModelInstalled.newValue);
        updateModelInstallUI();
      }
      if (changes.orbPosition && changes.orbPosition.newValue) {
        setOrbPosition(changes.orbPosition.newValue.left, changes.orbPosition.newValue.top);
      }
    });

    observer.observe(document.body || document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true
    });

    scheduleScan();
  }

  start();
})();