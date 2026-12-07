(function () {
  'use strict';

  function intersects(a, b, gap) {
    return a.left < b.left + b.width + gap &&
      a.left + a.width + gap > b.left &&
      a.top < b.top + b.height + gap &&
      a.top + a.height + gap > b.top;
  }

  function inside(rect, viewport) {
    return rect.left >= 6 && rect.top >= 6 &&
      rect.left + rect.width <= viewport.width - 6 &&
      rect.top + rect.height <= viewport.height - 6;
  }

  function arrange(items, obstacles, viewport, gap) {
    const spacing = Number.isFinite(gap) ? gap : 12;
    const placed = [];
    const results = [];

    for (const item of items) {
      const anchor = item.anchor;
      const width = Math.min(item.width, viewport.width - 12);
      const height = Math.min(item.height, viewport.height - 12);
      const right = anchor.right + spacing;
      const left = anchor.left - width - spacing;
      const centered = Math.max(6, Math.min(
        viewport.width - width - 6,
        anchor.left + (anchor.width - width) / 2
      ));
      const verticalOffsets = [0, -(height + spacing), height + spacing,
        -2 * (height + spacing), 2 * (height + spacing)];
      const candidates = [];

      for (const x of [right, left]) {
        for (const offset of verticalOffsets) {
          candidates.push({
            left: x,
            top: anchor.top + Math.min(8, anchor.height / 4) + offset,
            width,
            height
          });
        }
      }

      candidates.push(
        { left: centered, top: anchor.bottom + spacing, width, height },
        { left: centered, top: anchor.top - height - spacing, width, height },
        { left: centered, top: anchor.top + (anchor.height - height) / 2, width, height }
      );

      let selected = null;
      for (const candidate of candidates) {
        if (!inside(candidate, viewport)) continue;
        const blockedByQuestionOrPanel = obstacles.some((obstacle) =>
          obstacle.id !== item.id && intersects(candidate, obstacle, spacing / 2)
        );
        const blockedByAnotherBubble = placed.some((bubble) =>
          intersects(candidate, bubble, spacing)
        );
        if (!blockedByQuestionOrPanel && !blockedByAnotherBubble) {
          selected = candidate;
          break;
        }
      }

      const result = selected
        ? { id: item.id, visible: true, left: selected.left, top: selected.top, width, height }
        : { id: item.id, visible: false };
      if (selected) placed.push(selected);
      results.push(result);
    }

    return results;
  }

  globalThis.PHANTOM_LAYOUT = { arrange };
})();