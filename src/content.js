(function () {
  'use strict';

  if (window.__PHANTOM_BOOTED__) return;
  window.__PHANTOM_BOOTED__ = true;

  const ROOT_ID = 'phantom-extension-root';
  const state = {
    enabled: true,
    expanded: false,
    questions: [],
    cards: new Map(),
    paused: false,
    dragging: false,
    position: null
  };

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
  orb.title = 'Open PHANTOM';
  orb.setAttribute('aria-label', 'Open PHANTOM');
  orb.innerHTML = '<span class="orb-aura"></span><span class="orb-core">P</span><span class="orb-spark"></span>';
  root.appendChild(orb);

  const panel = document.createElement('section');
  panel.className = 'phantom-panel is-hidden';
  panel.setAttribute('aria-label', 'PHANTOM assistant');
  panel.innerHTML =
    '<header class="panel-header">' +
      '<div class="brand-lockup"><span class="brand-mark">P</span><div><div class="brand-name">PHANTOM</div><div class="brand-subtitle">LOCAL PAGE INTELLIGENCE</div></div></div>' +
      '<button class="icon-button close-panel" type="button" aria-label="Close panel">×</button>' +
    '</header>' +
    '<div class="panel-status"><span class="status-dot"></span><span class="status-label">Initialising page scan</span></div>' +
    '<div class="scan-summary"><div><strong class="question-count">0</strong><span>DETECTED</span></div><div><strong class="solved-count">0</strong><span>SOLVED</span></div></div>' +
    '<div class="panel-section-title">PAGE QUESTIONS <span class="section-line"></span></div>' +
    '<div class="question-list"><div class="empty-state">PHANTOM is looking for maths and physics questions on this page.</div></div>' +
    '<footer class="panel-footer"><button class="secondary-button scan-toggle" type="button">Pause scanning</button><button class="primary-button rescan-button" type="button">Rescan page <span>↻</span></button></footer>' +
    '<div class="panel-note">Processing stays in this browser. No paid AI API is used.</div>';
  root.appendChild(panel);

  const cardLayer = document.createElement('div');
  cardLayer.className = 'answer-layer';
  root.appendChild(cardLayer);

  const statusLabel = panel.querySelector('.status-label');
  const questionCount = panel.querySelector('.question-count');
  const solvedCount = panel.querySelector('.solved-count');
  const questionList = panel.querySelector('.question-list');
  const scanToggle = panel.querySelector('.scan-toggle');

  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (typeof text === 'string') element.textContent = text;
    return element;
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
    const height = Math.min(470, window.innerHeight - 24);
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
  }

  function createAnswerCard(question, solution, index) {
    const card = make('button', 'answer-card');
    card.type = 'button';
    card.setAttribute('aria-expanded', 'false');

    const eyebrow = make('span', 'answer-eyebrow', '✦ PHANTOM · Q' + (index + 1));
    const headline = make('span', 'answer-headline');
    const subline = make('span', 'answer-subline');

    if (solution.status === 'solved') {
      headline.textContent = solution.answer;
      subline.textContent = solution.title;
      card.classList.add('is-solved');
    } else {
      headline.textContent = 'Not solved yet';
      subline.textContent = 'Open for details';
      card.classList.add('is-pending');
    }

    const details = make('div', 'answer-details');
    if (solution.status === 'solved') {
      const formula = make('div', 'answer-formula', solution.formula);
      details.appendChild(formula);
      const list = make('ol', 'answer-steps');
      solution.steps.forEach((step) => list.appendChild(make('li', '', step)));
      details.appendChild(list);
    } else {
      details.appendChild(make('p', 'unsupported-copy', solution.reason));
      details.appendChild(make('p', 'unsupported-copy', 'PHANTOM currently supports selected arithmetic and introductory physics calculations. More methods will be added as the local reasoning engine develops.'));
    }

    card.append(eyebrow, headline, subline, details);
    card.addEventListener('click', () => {
      const open = card.classList.toggle('is-expanded');
      card.setAttribute('aria-expanded', String(open));
    });

    cardLayer.appendChild(card);
    return { card, question, solution };
  }

  function positionCard(item) {
    const element = item.question.element;
    if (!element || !element.isConnected) {
      item.card.remove();
      return;
    }

    const rect = element.getBoundingClientRect();
    const cardWidth = item.card.classList.contains('is-expanded') ? 300 : 190;
    const cardHeight = item.card.classList.contains('is-expanded') ? 210 : 70;
    let left = rect.right + 12;

    if (left + cardWidth > window.innerWidth - 8) {
      left = rect.left - cardWidth - 12;
    }
    left = Math.max(8, Math.min(window.innerWidth - cardWidth - 8, left));

    let top = rect.top + Math.min(8, rect.height / 4);
    top = Math.max(8, Math.min(window.innerHeight - cardHeight - 8, top));

    item.card.style.left = left + 'px';
    item.card.style.top = top + 'px';
  }

  function updatePositions() {
    for (const item of state.cards.values()) positionCard(item);
  }

  function renderQuestionList() {
    questionList.replaceChildren();
    if (!state.questions.length) {
      questionList.appendChild(make('div', 'empty-state',
        'No supported maths or physics questions detected yet. Try a worksheet or a page containing a calculation.'));
      return;
    }

    state.questions.forEach((item, index) => {
      const row = make('button', 'question-row');
      row.type = 'button';
      const number = make('span', 'question-number', String(index + 1).padStart(2, '0'));
      const copy = make('span', 'question-copy');
      copy.appendChild(make('strong', '', item.solution.status === 'solved' ? item.solution.answer : 'Awaiting solver'));
      copy.appendChild(make('small', '', item.solution.title || 'Detected question'));
      row.append(number, copy, make('span', 'row-arrow', '↗'));
      row.addEventListener('click', () => {
        item.question.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const card = item.card;
        const open = card.classList.toggle('is-expanded');
        card.setAttribute('aria-expanded', String(open));
        updatePositions();
      });
      questionList.appendChild(row);
    });
  }

  function updateSummary() {
    const solved = state.questions.filter((item) => item.solution.status === 'solved').length;
    questionCount.textContent = String(state.questions.length);
    solvedCount.textContent = String(solved);
    statusLabel.textContent = state.paused ? 'Scanning paused' :
      (state.questions.length ? 'Page analysis complete' : 'Monitoring this page');
    panel.querySelector('.status-dot').classList.toggle('is-paused', state.paused);
    renderQuestionList();
  }

  function scanPage() {
    if (!state.enabled || state.paused) return;

    const detected = globalThis.PHANTOM_DETECTOR.scan(document);
    const next = [];

    for (const question of detected) {
      const solution = globalThis.PHANTOM_SOLVER.solve(question.text);
      const item = createAnswerCard(question, solution, next.length);
      next.push({ question, solution, card: item.card });
    }

    cardLayer.replaceChildren();
    state.cards.clear();
    state.questions = next;

    next.forEach((item, index) => {
      const refreshed = createAnswerCard(item.question, item.solution, index);
      item.card = refreshed.card;
      state.cards.set(item.question.element, item);
    });

    updateSummary();
    updatePositions();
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

  orb.addEventListener('click', () => {
    if (!state.dragging) togglePanel();
  });

  panel.querySelector('.close-panel').addEventListener('click', () => togglePanel(false));
  panel.querySelector('.rescan-button').addEventListener('click', () => {
    statusLabel.textContent = 'Scanning page…';
    scanPage();
  });

  scanToggle.addEventListener('click', () => {
    state.paused = !state.paused;
    scanToggle.textContent = state.paused ? 'Resume scanning' : 'Pause scanning';
    if (state.paused) {
      statusLabel.textContent = 'Scanning paused';
    } else {
      scanPage();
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
      { enabled: true, autoAnswers: true, orbPosition: null },
      (settings) => {
        state.position = settings.orbPosition;
        if (state.position) setOrbPosition(state.position.left, state.position.top);
        else setOrbPosition(window.innerWidth - 78, window.innerHeight - 78);
        setEnabled(settings.enabled);
      }
    );

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.enabled) setEnabled(changes.enabled.newValue);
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