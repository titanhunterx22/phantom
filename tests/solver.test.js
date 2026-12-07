'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'solver.js'), 'utf8');
vm.runInThisContext(source, { filename: 'src/solver.js' });

const solver = globalThis.PHANTOM_SOLVER;
assert.ok(solver, 'solver module should register its public API');

assert.equal(solver.evaluateExpression('2 + 3 * 4'), 14);
assert.equal(solver.evaluateExpression('(10 - 4) / 3'), 2);
assert.equal(solver.evaluateExpression('2^3 + 1'), 9);
assert.equal(solver.evaluateExpression('-5 + 8'), 3);
assert.throws(() => solver.evaluateExpression('4 / 0'), /Division by zero/);

const work = solver.solve('Calculate the work done by a 47 N force pushing a pencil 0.26 m.');
assert.equal(work.status, 'solved');
assert.equal(work.answer, '12.22 J');

const speed = solver.solve('A car travels 120 metres in 6 seconds. Calculate its average speed.');
assert.equal(speed.status, 'solved');
assert.equal(speed.answer, '20 m/s');

const force = solver.solve('Calculate the force on a 2 kg mass accelerating at 3 m/s^2.');
assert.equal(force.status, 'solved');
assert.equal(force.answer, '6 N');

const weight = solver.solve('Calculate the weight of a 20 kg sack.');
assert.equal(weight.status, 'solved');
assert.equal(weight.answer, '196.2 N');

const linear = solver.solve('Solve 2x + 3 = 11.');
assert.equal(linear.status, 'solved');
assert.equal(linear.answer, '4');

const nonlinear = solver.solve('Solve x^2 = 9.');
assert.equal(nonlinear.status, 'unsupported');

const unsupported = solver.solve('Explain why the sky appears blue.');
assert.equal(unsupported.status, 'unsupported');

process.stdout.write('PHANTOM solver tests passed.\\n');