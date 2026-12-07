'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'bubble-layout.js'), 'utf8');
vm.runInThisContext(source, { filename: 'src/bubble-layout.js' });

const layout = globalThis.PHANTOM_LAYOUT;
assert.ok(layout, 'bubble layout should register its API');

const questions = [
  { id: 1, left: 120, top: 80, right: 370, bottom: 120, width: 250, height: 40 },
  { id: 2, left: 120, top: 135, right: 370, bottom: 175, width: 250, height: 40 },
  { id: 3, left: 120, top: 190, right: 370, bottom: 230, width: 250, height: 40 }
];

const items = questions.map((anchor, index) => ({
  id: index + 1,
  anchor,
  width: 184,
  height: 68
}));

const arranged = layout.arrange(items, questions, { width: 900, height: 600 }, 12);
const visible = arranged.filter((item) => item.visible);
assert.equal(visible.length, 3, 'all three answer bubbles should fit');

for (const bubble of visible) {
  const source = questions.find((question) => question.id === bubble.id);
  const coversSource = bubble.left < source.left + source.width + 6 &&
    bubble.left + bubble.width + 6 > source.left &&
    bubble.top < source.top + source.height + 6 &&
    bubble.top + bubble.height + 6 > source.top;
  assert.equal(coversSource, false, 'an answer bubble must stay beside its own question');
}

for (let index = 0; index < visible.length; index += 1) {
  for (let other = index + 1; other < visible.length; other += 1) {
    const a = visible[index];
    const b = visible[other];
    const overlap = a.left < b.left + b.width + 12 &&
      a.left + a.width + 12 > b.left &&
      a.top < b.top + b.height + 12 &&
      a.top + a.height + 12 > b.top;
    assert.equal(overlap, false, 'answer bubbles must not overlap');
  }
}

const cramped = layout.arrange(
  [{ id: 1, anchor: { left: 10, top: 10, right: 240, bottom: 150, width: 230, height: 140 }, width: 220, height: 130 }],
  [{ id: 1, left: 10, top: 10, right: 240, bottom: 150, width: 230, height: 140 }],
  { width: 250, height: 160 },
  12
);
assert.equal(cramped[0].visible, false, 'hide an answer bubble when no non-overlapping position exists');

process.stdout.write('PHANTOM bubble layout tests passed.\n');