(function () {
  'use strict';

  const QUESTION_WORDS = /\b(calculate|work out|solve|find|determine|evaluate|simplify|expand|factorise|factorize|differentiate|integrate|derive|prove|show that|rearrange|substitute|estimate|round|convert|percentage|percent|ratio|fraction|decimal|mean|median|mode|probability|area|perimeter|volume|surface area|circumference|angle|gradient|slope|sequence|nth term|function|coordinate|graph|inequality|simultaneous|quadratic|indices|standard form|significant figures|bounds|trigonometry|sine|cosine|tangent|hypotenuse|equation|expression|how far|how much|how fast|average speed|work done|force|acceleration|velocity|distance|energy|mass|weight|kinetic|potential energy)\b/i;
  const UNIT_OR_MATH = /(?:\d|[=+\\-×÷^])\s*(?:kg|g|m|cm|km|s|sec|n|j|\\/|×|÷)?/i;

  function visible(element) {
    if (!element || !element.isConnected) return false;
    if (element.closest('#phantom-extension-root')) return false;
    if (element.closest('script, style, noscript, input, textarea, select, button, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return false;
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function normalize(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function isQuestion(text) {
    if (!text || text.length < 12 || text.length > 700) return false;
    const hasNumber = /\d/.test(text);
    const hasMathLanguage = QUESTION_WORDS.test(text);
    const hasEquationShape = /\?/.test(text) && /[=+\\-×÷^]/.test(text);
    return hasNumber && (hasMathLanguage || hasEquationShape) && UNIT_OR_MATH.test(text);
  }

  function scan(root) {
    const selector = 'p, li, td, tr, article, section, div, [class*="question" i], [id*="question" i], [class*="problem" i]';
    const nodes = Array.from(root.querySelectorAll(selector));
    const candidates = [];

    for (const element of nodes) {
      if (!visible(element)) continue;
      const tag = element.tagName.toLowerCase();
      const classAndId = String(element.className || '') + ' ' + String(element.id || '');
      if (tag === 'div' && element.children.length > 2 && !/question|problem/i.test(classAndId)) continue;
      const text = normalize(element.innerText || element.textContent);
      if (!isQuestion(text)) continue;

      const directChildren = Array.from(element.children);
      if (directChildren.length > 4) {
        const combinedChildText = directChildren.map((child) => normalize(child.innerText || child.textContent)).join(' ');
        if (combinedChildText.length > text.length * 0.85) continue;
      }

      candidates.push({ element, text });
    }

    candidates.sort((a, b) => a.text.length - b.text.length);
    const selected = [];
    const seenText = new Set();

    for (const candidate of candidates) {
      const key = candidate.text.toLowerCase();
      if (seenText.has(key)) continue;

      const isBroadWrapper = selected.some((item) =>
        candidate.element.contains(item.element) && candidate.text.includes(item.text)
      );
      if (isBroadWrapper) continue;

      selected.push(candidate);
      seenText.add(key);
    }

    return selected.sort((a, b) => {
      const position = a.element.compareDocumentPosition(b.element);
      return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
  }

  globalThis.PHANTOM_DETECTOR = { scan };
})();